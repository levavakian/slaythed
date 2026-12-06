// The master's side of a room: its game is the server. It holds the room, applies the master's
// actions, every player's, and their agent's, and sends each player the room as they may see it.

import type { Rng } from '../game/dice'
import { act, arrive, depart, describeRoom, everyoneAway, MASTER, viewFor, type Action, type Room } from '../game/room'
import { Link, type BrokerConfig } from './link'
import { AGENT_REQUEST_LIFE, newId, signAgent, topics, type AgentRequest, type MasterMessage, type PlayerMessage } from './protocol'
import { Store } from './store'

/** How often the master ticks, in ms. A player not heard from for GONE_AFTER is marked away. */
export const TICK_EVERY = 4000
const GONE_AFTER = 13_000
/** How many action results are remembered, to answer an action sent again without applying it twice. */
const REMEMBERED = 500
const TAKEN = 'Someone joined under your name from another tab or device.'

/** replaced: the room was opened again (a reload, or another tab), and that opening runs it now. */
export type HostStatus = 'connecting' | 'online' | 'offline' | 'replaced'

export interface HostSnapshot {
  room: Room
  status: HostStatus
  /** Why the connection was lost, when the broker said. */
  error: string | null
  /** What the master's agent did last, numbered so that the same news twice shows twice. */
  news: { text: string; n: number } | null
}

export class Host extends Store<HostSnapshot> {
  /** This opening of the room. A later opening has a larger one: the players follow it, and this one gives way. */
  readonly inc = Date.now()
  private link: Link
  private topics: ReturnType<typeof topics>
  private rng: Rng
  private onRoom: (room: Room) => void
  /** When each player's tab was last heard from. */
  private heard = new Map<string, number>()
  /** Tabs whose seat another tab took. They are turned away, so that one that wakes up later does not take it back. */
  private ousted = new Set<string>()
  /** The results of players' actions, by tab and action id. */
  private done = new Map<string, string | null>()
  private timer: ReturnType<typeof setInterval>

  /** onRoom is told of every change, to save it. */
  constructor(config: BrokerConfig, room: Room, rng: Rng, onRoom: (room: Room) => void) {
    super({ room: everyoneAway(room), status: 'connecting', error: null, news: null })
    this.rng = rng
    this.onRoom = onRoom
    this.topics = topics(room.code)
    this.link = new Link(config, {
      id: `slaythed_m_${newId()}`,
      will: { topic: this.topics.all, message: { type: 'away', inc: this.inc } satisfies MasterMessage },
      topics: [this.topics.fromAny, this.topics.all],
      onReady: () => {
        // Players who were here when the connection went get a fresh while to say so again.
        const now = Date.now()
        for (const seat of this.snapshot.room.seats) if (seat.online) this.heard.set(seat.client, now)
        this.set({ status: 'online', error: null })
        this.tick()
        this.sendAll()
      },
      onLost: (error) => {
        if (this.snapshot.status !== 'replaced') this.set({ status: 'offline', error: error ?? this.snapshot.error })
      },
      onMessage: (topic, message) => this.receive(topic, message),
    })
    this.timer = setInterval(() => this.beat(), TICK_EVERY)
  }

  /** The master's own action. Returns why it was refused, or null. */
  act(action: Action): string | null {
    if (this.snapshot.status === 'replaced') return 'This room is open in another tab now.'
    const result = act(this.snapshot.room, MASTER, action, this.rng)
    if (!result.error) this.change(result.room)
    return result.error
  }

  /** Leaves the room. The players are told it is closed, and come back when it is opened again. */
  close() {
    clearInterval(this.timer)
    if (this.snapshot.status !== 'replaced') this.link.send(this.topics.all, { type: 'closed', inc: this.inc } satisfies MasterMessage)
    this.link.close()
  }

  private receive(topic: string, message: unknown) {
    if (this.snapshot.status === 'replaced') return
    if (topic === this.topics.all) {
      // This opening's own ticks come back to it, and old openings' wills; a newer opening takes over.
      const { inc } = message as { inc?: unknown }
      if (typeof inc === 'number' && inc > this.inc) {
        clearInterval(this.timer)
        this.set({ status: 'replaced' })
        this.link.close()
      }
      return
    }
    const client = topic.slice(topic.lastIndexOf('/') + 1)
    const said = message as PlayerMessage
    if (this.ousted.has(client)) {
      if (said.type !== 'bye') this.send(client, { type: 'refused', why: TAKEN })
    } else if (said.type === 'hello') {
      this.hello(client, said)
    } else if (said.type === 'act') {
      this.playerAct(client, said)
    } else if (said.type === 'agent') {
      void this.agent(client, said)
    } else if (said.type === 'bye') {
      this.heard.delete(client)
      this.change(depart(this.snapshot.room, client))
    }
  }

  private hello(client: string, said: Extract<PlayerMessage, { type: 'hello' }>) {
    this.heard.set(client, Date.now())
    const { room } = this.snapshot
    const arrived = arrive(room, client, String(said.name))
    if ('error' in arrived) return this.send(client, { type: 'refused', why: arrived.error })
    if (arrived.ousted) {
      this.ousted.add(arrived.ousted)
      this.heard.delete(arrived.ousted)
      this.send(arrived.ousted, { type: 'refused', why: TAKEN })
    }
    if (arrived.room !== room) this.change(arrived.room)
    else if (said.inc !== this.inc || said.rev !== room.rev) this.sendState(client)
  }

  private playerAct(client: string, said: Extract<PlayerMessage, { type: 'act' }>) {
    this.heard.set(client, Date.now())
    const key = `${client} ${said.id}`
    if (this.done.has(key)) return this.send(client, { type: 'ack', id: said.id, error: this.done.get(key)! })
    let { room } = this.snapshot
    const seat = room.seats.find((s) => s.client === client)
    if (!seat) return this.send(client, { type: 'ack', id: said.id, error: 'You are not in this room.' })
    if (!seat.online) {
      const back = arrive(room, client, seat.name)
      if (!('error' in back)) room = back.room
    }
    const result = act(room, { kind: 'seat', id: seat.id }, said.action, this.rng)
    this.done.set(key, result.error)
    if (this.done.size > REMEMBERED) this.done.delete(this.done.keys().next().value!)
    this.change(result.room)
    // After the state, on the same topic, so that the player has the state when the ack arrives.
    this.send(client, { type: 'ack', id: said.id, error: result.error })
  }

  /** An agent's request, done as the master's action once its signature shows it has the room's agent key. */
  private async agent(client: string, said: Extract<PlayerMessage, { type: 'agent' }>) {
    const reply = (error: string | null, result?: unknown) => this.send(client, { type: 'agentReply', id: String(said.id), error, ...(result === undefined ? {} : { result }) })
    if (typeof said.id !== 'string' || typeof said.body !== 'string' || typeof said.sig !== 'string' || typeof said.at !== 'number') return reply('That request makes no sense.')
    if (Math.abs(Date.now() - said.at) > AGENT_REQUEST_LIFE) return reply('That request is too old, or the clock of the computer that sent it is wrong.')
    const { agentKey, code } = this.snapshot.room
    if ((await signAgent(agentKey, code, said.id, said.at, said.body)) !== said.sig) {
      return reply(`That is not room ${code}'s agent key. The master's screen shows it, under Agent.`)
    }
    // Only after the signature, which is awaited: a copy of this request that came meanwhile is done by now.
    const done = `agent ${said.id}`
    if (this.done.has(done)) return reply(this.done.get(done)!)
    if (this.snapshot.status === 'replaced') return
    let request: AgentRequest
    try {
      request = JSON.parse(said.body) as AgentRequest
    } catch {
      return reply('That request makes no sense.')
    }
    if (request.do === 'describe') return reply(null, describeRoom(this.snapshot.room))
    const action = agentAction(request)
    if (!action) return reply('That request makes no sense.')
    const result = act(this.snapshot.room, MASTER, action, this.rng)
    this.done.set(done, result.error)
    if (result.error) return reply(result.error)
    this.change(result.room)
    const pack = action.type === 'addPack' ? result.room.packs.at(-1)! : null
    const text =
      action.type === 'addPack'
        ? `Your agent added ${pack!.names.join(', ')}.`
        : action.type === 'giveCard'
          ? `Your agent gave ${action.count === 1 ? 'a card' : `${action.count} cards`} to ${action.fighter}.`
          : 'Your agent took out some of its cards.'
    this.set({ news: { text, n: (this.snapshot.news?.n ?? 0) + 1 } })
    reply(null, pack && { pack: pack.id, ids: pack.ids, names: pack.names })
  }

  /** Ticks, and marks away the players who have gone quiet. */
  private beat() {
    if (this.snapshot.status !== 'online') return
    this.tick()
    const now = Date.now()
    let { room } = this.snapshot
    for (const seat of room.seats) {
      if (seat.online && now - (this.heard.get(seat.client) ?? 0) > GONE_AFTER) room = depart(room, seat.client)
    }
    this.change(room)
  }

  private change(room: Room) {
    if (room === this.snapshot.room) return
    this.set({ room })
    this.onRoom(room)
    this.sendAll()
  }

  private tick() {
    this.link.send(this.topics.all, { type: 'tick', inc: this.inc, rev: this.snapshot.room.rev } satisfies MasterMessage)
  }

  private sendAll() {
    for (const seat of this.snapshot.room.seats) if (seat.online) this.sendState(seat.client)
  }

  private sendState(client: string) {
    const { room } = this.snapshot
    const seat = room.seats.find((s) => s.client === client)
    if (seat) this.send(client, { type: 'state', inc: this.inc, view: viewFor(room, { kind: 'seat', id: seat.id }) })
  }

  private send(client: string, message: MasterMessage) {
    this.link.send(this.topics.to(client), message)
  }
}

/** The master's action an agent's request asks for, if it is one an agent may ask for. */
function agentAction(request: AgentRequest): Action | null {
  switch (request?.do) {
    case 'add':
      return typeof request.source === 'string' ? { type: 'addPack', source: request.source } : null
    case 'remove':
      return { type: 'removePack', packId: String(request.pack) }
    case 'give':
      return { type: 'giveCard', cardId: String(request.card), fighter: String(request.fighter), to: request.to ?? 'hand', count: request.count ?? 1 }
  }
  return null
}
