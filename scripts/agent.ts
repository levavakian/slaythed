// How an agent adds cards and effects to a game while it is played (human/design.md section 2). It
// talks to the master's game through the broker, as the players' games do, and signs what it asks
// with the room's agent key, which the master's screen shows under Agent. The players' games need
// nothing new: the master's game runs the cards and sends them what to show.
// See .agents/skills/adding-live-cards for how to write cards.
//
//   node scripts/agent.ts check <cards.js>     compile cards and try them out here, without a room
//   node scripts/agent.ts describe             the room: who is fighting, with what, and the cards there are
//   node scripts/agent.ts add <cards.js>       check cards, then add them to the room
//   node scripts/agent.ts give <card> <fighter> [--pile hand|draw|discard] [--count N]
//   node scripts/agent.ts remove <pack>        take out cards added before (describe lists the packs)
//
// The room and its key come from --room and --key, or SLAYTHED_ROOM and SLAYTHED_KEY. --broker (or
// SLAYTHED_BROKER) points it at another broker, such as ws://localhost:9001 from `npm run broker`.

import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import mqtt from 'mqtt'
import { checkPack } from '../src/game/check.ts'
import { BROKER } from '../src/net/config.ts'
import { cleanCode, CODE_LENGTH, newId, signAgent, topics, type AgentRequest, type MasterMessage, type PlayerMessage } from '../src/net/protocol.ts'

const USAGE = `Usage:
  node scripts/agent.ts check <cards.js>
  node scripts/agent.ts describe --room ABCDE --key KEY
  node scripts/agent.ts add <cards.js> --room ABCDE --key KEY
  node scripts/agent.ts give <card-id> <fighter-name> [--pile hand|draw|discard] [--count N] --room ABCDE --key KEY
  node scripts/agent.ts remove <pack-id> --room ABCDE --key KEY`

/** How long to wait for the master's game to answer. */
const PATIENCE = 20_000
/** A request is sent again this often until answered: the master's game does it once. */
const RESEND_EVERY = 3000

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    room: { type: 'string' },
    key: { type: 'string' },
    broker: { type: 'string' },
    pile: { type: 'string', default: 'hand' },
    count: { type: 'string', default: '1' },
    help: { type: 'boolean', short: 'h' },
  },
})
const [command, ...args] = positionals

try {
  const result = await run()
  if (result !== undefined) console.log(typeof result === 'string' ? result : JSON.stringify(result, null, 2))
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(1)
}

async function run(): Promise<unknown> {
  if (values.help || !command) return USAGE
  switch (command) {
    case 'check': {
      const { pack } = checkPack(source(args[0]), [], 'check')
      return `It works: ${pack.names.join(', ')} (${pack.ids.join(', ')}).`
    }
    case 'describe':
      return ask({ do: 'describe' })
    case 'add': {
      const text = source(args[0])
      checkPack(text, [], 'check')
      return ask({ do: 'add', source: text })
    }
    case 'give': {
      const [card, fighter] = args
      if (!card || !fighter) throw new Error(`Say which card, and to whom.\n${USAGE}`)
      const to = values.pile
      if (to !== 'hand' && to !== 'draw' && to !== 'discard') throw new Error('--pile is hand, draw, or discard.')
      await ask({ do: 'give', card, fighter, to, count: Number(values.count) })
      return `Gave ${fighter} ${values.count} ${card}.`
    }
    case 'remove':
      if (!args[0]) throw new Error(`Say which pack: describe lists them.\n${USAGE}`)
      await ask({ do: 'remove', pack: args[0] })
      return `Took out ${args[0]}.`
  }
  throw new Error(USAGE)
}

function source(path: string | undefined): string {
  if (!path) throw new Error(`Say which file has the cards.\n${USAGE}`)
  return readFileSync(path, 'utf8')
}

/** Asks the room's master's game, signed with the room's agent key, and waits for its answer. */
async function ask(request: AgentRequest): Promise<unknown> {
  const code = cleanCode(values.room ?? process.env.SLAYTHED_ROOM ?? '')
  const key = (values.key ?? process.env.SLAYTHED_KEY ?? '').trim()
  if (code.length !== CODE_LENGTH) throw new Error('Say which room: --room ABCDE, or SLAYTHED_ROOM.')
  if (!key) throw new Error("Give the room's agent key: --key, or SLAYTHED_KEY. The master's screen shows it, under Agent.")
  const url = values.broker ?? process.env.SLAYTHED_BROKER
  const broker = url ? { url } : BROKER
  const room = topics(code)
  const client = newId()
  const link = await mqtt.connectAsync(broker.url, {
    clientId: `slaythed_a_${client}`,
    username: broker.username,
    password: broker.password,
    protocolVersion: 4,
    clean: true,
    connectTimeout: 15_000,
    reconnectPeriod: 0,
  })
  let resend: ReturnType<typeof setInterval> | undefined
  try {
    await link.subscribeAsync(room.to(client), { qos: 1 })
    const id = newId()
    const at = Date.now()
    const body = JSON.stringify(request)
    const message: PlayerMessage = { type: 'agent', id, at, body, sig: await signAgent(key, code, id, at, body) }
    const answer = new Promise<Extract<MasterMessage, { type: 'agentReply' }>>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`Room ${code}'s master did not answer. Is the master's game open on that room?`)), PATIENCE)
      link.on('message', (_topic, payload) => {
        const said = JSON.parse(payload.toString()) as MasterMessage
        if (said.type === 'agentReply' && said.id === id) {
          clearTimeout(timer)
          resolve(said)
        }
      })
    })
    const send = () => link.publish(room.from(client), JSON.stringify(message), { qos: 1 })
    send()
    resend = setInterval(send, RESEND_EVERY)
    const { error, result } = await answer
    if (error) throw new Error(error)
    return result ?? null
  } finally {
    clearInterval(resend)
    await link.endAsync()
  }
}
