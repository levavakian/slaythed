// The master's game and the players' games, talking through a real MQTT broker on this machine.

import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import mqtt from 'mqtt'
import { afterAll, beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest'
import { startBroker } from '../scripts/broker.ts'
import { MASTER, newRoom, viewFor, type Room } from '../src/game/room'
import { Host } from '../src/net/host'
import type { BrokerConfig } from '../src/net/link'
import { PlayerLink } from '../src/net/player'
import { signAgent, topics, type AgentRequest, type MasterMessage, type PlayerMessage } from '../src/net/protocol'

/** Every die rolls its middle face: a d20 rolls 11, a d6 4, and a d3 2. */
const rng = () => 0.5
let broker: Awaited<ReturnType<typeof startBroker>>
let config: BrokerConfig

beforeAll(async () => {
  broker = await startBroker()
  config = { url: broker.url }
})
afterAll(() => broker.close())

function host(room: Room, onRoom: (room: Room) => void = () => {}) {
  const made = new Host(config, room, rng, onRoom)
  onTestFinished(() => made.close())
  return made
}

function player(code: string, name: string) {
  const made = new PlayerLink(config, code, name)
  onTestFinished(() => made.leave())
  return made
}

describe('multiplayer', () => {
  it('plays a fight between the master and two players, each seeing only what is theirs', async () => {
    let saved = newRoom('FIGHT')
    const master = host(saved, (room) => (saved = room))
    const ann = player('FIGHT', 'Ann')
    const bob = player('FIGHT', 'Bob')
    await vi.waitFor(() => expect(master.getSnapshot().room.seats).toHaveLength(2))
    expect(await ann.act({ type: 'pickCharacter', characterId: 'levitica' })).toBeNull()
    expect(await bob.act({ type: 'pickCharacter', characterId: 'kelvin' })).toBeNull()
    const seat = (name: string) => `seat:${master.getSnapshot().room.seats.find((s) => s.name === name)!.id}`

    // The master's encounter, with the enemy going between the two players.
    expect(master.act({ type: 'addEnemy', defId: 'bodymod-1' })).toBeNull()
    const enemy = `enemy:${master.getSnapshot().room.setup.enemies[0].key}`
    master.act({ type: 'setRoll', key: seat('Ann'), roll: 15 })
    master.act({ type: 'setRoll', key: enemy, roll: 10 })
    master.act({ type: 'setRoll', key: seat('Bob'), roll: 5 })
    await vi.waitFor(() => expect(bob.getSnapshot().view?.rev).toBe(master.getSnapshot().room.rev))
    expect(JSON.stringify(bob.getSnapshot().view)).not.toContain('bodymod-1')

    expect(master.act({ type: 'startCombat' })).toBeNull()
    await vi.waitFor(() => expect(bob.getSnapshot().view?.combat?.order).toEqual([seat('Ann'), enemy, seat('Bob')]))

    // Ann shoots, with a Shoot the master gave her: everyone sees the enemy hurt, and only Ann sees her hand.
    const fighterIn = (link: PlayerLink, id: string) => link.getSnapshot().view!.combat!.fighters.find((f) => f.id === id)!
    expect(master.act({ type: 'giveCard', fighter: 'Ann', cardId: 'shoot', to: 'hand', count: 1 })).toBeNull()
    await vi.waitFor(() => expect(fighterIn(ann, seat('Ann')).hand).toHaveLength(6))
    const shoot = fighterIn(ann, seat('Ann')).hand!.at(-1)!
    expect(shoot).toMatchObject({ name: 'Shoot', cost: 1, keywords: ['Attack roll'], targets: [enemy] })
    expect(await ann.act({ type: 'playCard', fighterId: seat('Ann'), cardUid: shoot.uid, targetId: enemy })).toBeNull()
    await vi.waitFor(() => expect(fighterIn(bob, enemy).hp).toBe(6))
    expect(fighterIn(bob, seat('Ann'))).toMatchObject({ hand: null, handCount: 5 })
    expect(fighterIn(ann, seat('Ann')).hand).toHaveLength(5)

    // Bob cannot act for Ann, and the master plays the enemy's turn.
    expect(await bob.act({ type: 'endTurn', fighterId: seat('Ann') })).toBe('Ann is not yours to play.')
    expect(await ann.act({ type: 'endTurn', fighterId: seat('Ann') })).toBeNull()
    expect(master.act({ type: 'giveCard', fighter: 'Bodymod', cardId: 'punch-sequence', to: 'hand', count: 1 })).toBeNull()
    const punch = viewFor(master.getSnapshot().room, MASTER).combat!.fighters.find((f) => f.id === enemy)!.hand!.at(-1)!
    expect(master.act({ type: 'playCard', fighterId: enemy, cardUid: punch.uid, targetId: seat('Bob') })).toBeNull()
    await vi.waitFor(() => expect(fighterIn(bob, seat('Bob')).hp).toBe(14))

    // The master's game saved every change.
    expect(saved).toBe(master.getSnapshot().room)
  })

  it('applies an action that arrives twice only once', async () => {
    const master = host(newRoom('TWICE'))
    const room = topics('TWICE')
    const tab = await mqtt.connectAsync(broker.url)
    onTestFinished(() => void tab.endAsync())
    const acks: MasterMessage[] = []
    tab.on('message', (_topic, payload) => {
      const message = JSON.parse(payload.toString()) as MasterMessage
      if (message.type === 'ack') acks.push(message)
    })
    await tab.subscribeAsync(room.to('tab'))
    const say = (message: PlayerMessage) => tab.publishAsync(room.from('tab'), JSON.stringify(message), { qos: 1 })

    await say({ type: 'hello', name: 'Ann', inc: 0, rev: 0 })
    await say({ type: 'act', id: 'pick', action: { type: 'pickCharacter', characterId: 'sauren' } })
    await vi.waitFor(() => expect(acks).toEqual([{ type: 'ack', id: 'pick', error: null }]))
    master.act({ type: 'addEnemy', defId: 'vc-1' })
    master.act({ type: 'startCombat' })
    const ann = `seat:${master.getSnapshot().room.seats[0].id}`

    // Ending Ann's turn twice would be refused the second time: by then it is the enemy's turn.
    await say({ type: 'act', id: 'end', action: { type: 'endTurn', fighterId: ann } })
    await say({ type: 'act', id: 'end', action: { type: 'endTurn', fighterId: ann } })
    await vi.waitFor(() => expect(acks).toHaveLength(3))
    expect(acks.slice(1)).toEqual([
      { type: 'ack', id: 'end', error: null },
      { type: 'ack', id: 'end', error: null },
    ])
    expect(master.getSnapshot().room.combat!.turn).toBe(1)
  })

  it('moves the players to the newest opening of the room, and the older one gives way', async () => {
    let saved = newRoom('AGAIN')
    const first = host(saved, (room) => (saved = room))
    const ann = player('AGAIN', 'Ann')
    await vi.waitFor(() => expect(ann.getSnapshot().status).toBe('joined'))
    expect(await ann.act({ type: 'pickCharacter', characterId: 'kelvin' })).toBeNull()

    // The master reloads, or opens the room in another tab, from what was saved.
    const second = host(saved, (room) => (saved = room))
    await vi.waitFor(() => expect(first.getSnapshot().status).toBe('replaced'))
    await vi.waitFor(() => expect(second.getSnapshot().room.seats).toEqual([expect.objectContaining({ name: 'Ann', characterId: 'kelvin', online: true })]))
    expect(await ann.act({ type: 'pickCharacter', characterId: 'levitica' })).toBeNull()
    expect(second.getSnapshot().room.seats[0].characterId).toBe('levitica')
    expect(first.act({ type: 'addEnemy', defId: 'vc-1' })).toBe('This room is open in another tab now.')
  })

  it('gives a seat to whoever joins under its name, and turns away the tab that had it', async () => {
    host(newRoom('NAMES'))
    const phone = player('NAMES', 'Ann')
    await vi.waitFor(() => expect(phone.getSnapshot().status).toBe('joined'))
    expect(await phone.act({ type: 'pickCharacter', characterId: 'sauren' })).toBeNull()

    const laptop = player('NAMES', 'ann')
    await vi.waitFor(() => expect(phone.getSnapshot()).toMatchObject({ status: 'refused', why: expect.stringMatching(/another tab or device/) }))
    await vi.waitFor(() => expect(laptop.getSnapshot().view?.seats).toEqual([expect.objectContaining({ name: 'Ann', characterId: 'sauren', online: true })]))
  })

  it("lets the master's agent add cards to a fight and give them out, with the room's agent key", async () => {
    const master = host(newRoom('AGENT'))
    const ann = player('AGENT', 'Ann')
    await vi.waitFor(() => expect(ann.getSnapshot().status).toBe('joined'))
    expect(await ann.act({ type: 'pickCharacter', characterId: 'levitica' })).toBeNull()
    master.act({ type: 'addEnemy', defId: 'seeber-1' })
    master.act({ type: 'startCombat' })
    const { agentKey } = master.getSnapshot().room
    const echo = fileURLToPath(new URL('../.agents/skills/adding-live-cards/examples/triple-echo.js', import.meta.url))

    await expect(agent('add', echo, '--key', 'not-the-key')).rejects.toThrow(/not room AGENT's agent key/)
    expect(await agent('add', echo, '--key', agentKey)).toContain('"Triple Echo"')
    expect(await agent('give', 'triple-echo', 'Ann', '--key', agentKey)).toBe('Gave Ann 1 triple-echo.')
    expect(JSON.parse(await agent('describe', '--key', agentKey))).toMatchObject({ custom: [{ names: ['Triple Echo', 'Echo'] }] })
    expect(master.getSnapshot().news?.text).toBe('Your agent gave a card to Ann.')

    const me = () => ann.getSnapshot().view!.combat!.fighters.find((f) => f.seat === ann.getSnapshot().view!.you)!
    await vi.waitFor(() => expect(me().hand!.at(-1)).toMatchObject({ name: 'Triple Echo', custom: true }))
    expect(await ann.act({ type: 'playCard', fighterId: me().id, cardUid: me().hand!.at(-1)!.uid })).toBeNull()
    await vi.waitFor(() => expect(me().mana).toBe(6))

    // The script sends a request again until it is answered, and the broker may bring one twice: it is done once.
    const tab = await mqtt.connectAsync(broker.url)
    onTestFinished(() => void tab.endAsync())
    const replies: MasterMessage[] = []
    tab.on('message', (_topic, payload) => replies.push(JSON.parse(payload.toString()) as MasterMessage))
    await tab.subscribeAsync(topics('AGENT').to('tab'))
    const at = Date.now()
    const body = JSON.stringify({ do: 'give', card: 'triple-echo', fighter: 'Ann' } satisfies AgentRequest)
    const request: PlayerMessage = { type: 'agent', id: 'twice', at, body, sig: await signAgent(agentKey, 'AGENT', 'twice', at, body) }
    await Promise.all([1, 2].map(() => tab.publishAsync(topics('AGENT').from('tab'), JSON.stringify(request), { qos: 1 })))
    await vi.waitFor(() => expect(replies).toHaveLength(2))
    expect(replies).toEqual([1, 2].map(() => expect.objectContaining({ type: 'agentReply', id: 'twice', error: null })))
    const annOnField = master.getSnapshot().room.combat!.fighters.find((f) => f.name === 'Ann')!
    expect(annOnField.hand.filter((card) => card.cardId === 'triple-echo')).toHaveLength(1)
  })
})

/** Runs scripts/agent.ts against the test's broker and room AGENT: what it prints, or an error with what it said was wrong. */
async function agent(...args: string[]): Promise<string> {
  const script = fileURLToPath(new URL('../scripts/agent.ts', import.meta.url))
  try {
    const { stdout } = await promisify(execFile)(process.execPath, [script, ...args, '--room', 'AGENT', '--broker', broker.url])
    return stdout.trim()
  } catch (error) {
    throw new Error((error as { stderr?: string }).stderr || String(error))
  }
}
