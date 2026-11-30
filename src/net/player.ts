// A player's side of a room: says hello until the master answers, shows the room as the master
// sends it, and sends the player's actions to the master.

import type { Action, RoomView } from '../game/room'
import { TICK_EVERY } from './host'
import { Link, type BrokerConfig } from './link'
import { newId, topics, type MasterMessage, type PlayerMessage } from './protocol'
import { Store } from './store'

const HELLO_EVERY = 4000
const MASTER_GONE_AFTER = TICK_EVERY * 3 + 1000
/** An action is sent again this often until the master acknowledges it, and given up on after GIVE_UP_AFTER. */
const RETRY_EVERY = 2500
const GIVE_UP_AFTER = 15_000

/**
 * waiting: no master has answered yet. away: the master went quiet or lost its connection.
 * closed: the master left the room. In those three it keeps listening, and is back in the room as
 * soon as the master opens it again. refused: the master turned this tab away, and it has stopped.
 */
export type PlayerStatus = 'waiting' | 'joined' | 'away' | 'closed' | 'refused'

export interface PlayerSnapshot {
  status: PlayerStatus
  /** Whether this tab's own connection to the broker is up. */
  online: boolean
  view: RoomView | null
  why: string | null
}

interface Pending {
  action: Action
  resolve(error: string | null): void
  since: number
  sentAt: number
}

export class PlayerLink extends Store<PlayerSnapshot> {
  /** This join's id: the master knows the tab by it, and answers it on a topic of its own. */
  readonly client = newId()
  readonly code: string
  readonly name: string
  private link: Link
  private topics: ReturnType<typeof topics>
  /** The opening of the room that the view is from. */
  private inc = 0
  private heardAt = 0
  private saidAt = 0
  private pending = new Map<string, Pending>()
  private timer: ReturnType<typeof setInterval>

  constructor(config: BrokerConfig, code: string, name: string) {
    super({ status: 'waiting', online: false, view: null, why: null })
    this.code = code
    this.name = name
    this.topics = topics(code)
    this.link = new Link(config, {
      id: `slaythed_p_${this.client}`,
      will: { topic: this.topics.from(this.client), message: { type: 'bye' } satisfies PlayerMessage },
      topics: [this.topics.to(this.client), this.topics.all],
      onReady: () => {
        this.set({ online: true })
        this.hello()
      },
      onLost: (error) => this.set({ online: false, why: error ?? this.snapshot.why }),
      onMessage: (topic, message) => this.receive(topic, message as MasterMessage),
    })
    this.timer = setInterval(() => this.beat(), 1000)
  }

  /** Sends an action to the master. Resolves with why it was refused, or null once it is done. */
  act(action: Action): Promise<string | null> {
    if (this.snapshot.status === 'refused') return Promise.resolve(this.snapshot.why)
    const id = newId()
    return new Promise((resolve) => {
      const now = Date.now()
      this.pending.set(id, { action, resolve, since: now, sentAt: now })
      this.say({ type: 'act', id, action })
    })
  }

  leave() {
    if (this.snapshot.status === 'refused') return
    this.stop('You left the room.')
    this.say({ type: 'bye' })
    this.link.close()
  }

  private say(message: PlayerMessage) {
    this.link.send(this.topics.from(this.client), message)
  }

  private hello() {
    this.saidAt = Date.now()
    this.say({ type: 'hello', name: this.name, inc: this.inc, rev: this.snapshot.view?.rev ?? 0 })
  }

  private beat() {
    const now = Date.now()
    const { online, status } = this.snapshot
    if (online && now - this.saidAt >= HELLO_EVERY) this.hello()
    if (status === 'joined' && now - this.heardAt > MASTER_GONE_AFTER) this.set({ status: 'away' })
    for (const [id, pending] of this.pending) {
      if (now - pending.since > GIVE_UP_AFTER) {
        this.pending.delete(id)
        pending.resolve('The master did not answer. Try again.')
      } else if (online && now - pending.sentAt > RETRY_EVERY) {
        pending.sentAt = now
        this.say({ type: 'act', id, action: pending.action })
      }
    }
  }

  private receive(topic: string, message: MasterMessage) {
    if (this.snapshot.status === 'refused') return
    const now = Date.now()
    if (topic === this.topics.all) {
      if (!('inc' in message) || message.inc < this.inc) return
      this.heardAt = now
      if (message.type === 'tick') {
        // A newer opening of the room, or a change this tab missed: ask for the room.
        if (message.inc > this.inc || message.rev > (this.snapshot.view?.rev ?? 0)) this.hello()
        else if (this.snapshot.status === 'away') this.set({ status: 'joined' })
      } else if (message.inc === this.inc && (message.type === 'away' || message.type === 'closed')) {
        this.set({ status: message.type })
      }
      return
    }
    if (message.type === 'state') {
      if (message.inc < this.inc || (message.inc === this.inc && message.view.rev < (this.snapshot.view?.rev ?? 0))) return
      this.inc = message.inc
      this.heardAt = now
      this.set({ status: 'joined', view: message.view, why: null })
    } else if (message.type === 'ack') {
      const pending = this.pending.get(message.id)
      this.pending.delete(message.id)
      pending?.resolve(message.error)
    } else if (message.type === 'refused') {
      this.stop(message.why)
      this.link.close()
    }
  }

  private stop(why: string) {
    clearInterval(this.timer)
    this.set({ status: 'refused', why })
    for (const pending of this.pending.values()) pending.resolve(why)
    this.pending.clear()
  }
}
