// What the master's game, the players' games, and an agent say to one another through the broker.
//
// The master's game is the server: it holds the room, applies every action, and tells each
// player what they may see of it. Players talk only to the master, never to each other. An agent
// (scripts/agent.ts) talks to the master like a player, and signs what it asks with the room's
// agent key, which only the master's game and the agent know: the key itself is never sent.

import type { Action, Pile, RoomView } from '../game/room'

/** Games of another version neither hear nor disturb this one: the version is in every topic. */
export const VERSION = 2
/** No letter or figure that is easily misread when read out. */
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const CODE_LENGTH = 5

export function topics(code: string) {
  const base = `slaythed/v${VERSION}/${code}`
  return {
    /** The master's ticks, and its last will, which every player hears. */
    all: `${base}/all`,
    /** What players say to the master: one topic each, so that each can leave a will there. */
    fromAny: `${base}/from/+`,
    from: (client: string) => `${base}/from/${client}`,
    /** What the master says to one player alone. */
    to: (client: string) => `${base}/to/${client}`,
  }
}

export type PlayerMessage =
  /** Join, or say you are still here. inc and rev say which state you have, so the master knows whether to send a newer one. */
  | { type: 'hello'; name: string; inc: number; rev: number }
  /** An action, sent again until acknowledged; the master applies each id once. */
  | { type: 'act'; id: string; action: Action }
  /** Leaving. Also the will the broker sends for a connection lost without a goodbye. */
  | { type: 'bye' }
  /** An agent's request: body is an AgentRequest as JSON, at when it was made (ms since 1970), sig its signature (signAgent). */
  | { type: 'agent'; id: string; at: number; body: string; sig: string }

/** What an agent may ask the master's game: the room as it stands, new cards and statuses (JavaScript, as game/library.ts compiles it), taking them out again, and giving a card to a fighter. */
export type AgentRequest =
  | { do: 'describe' }
  | { do: 'add'; source: string }
  | { do: 'remove'; pack: string }
  | { do: 'give'; card: string; fighter: string; to?: Pile; count?: number }

export type MasterMessage =
  /** The room as this player may see it. inc is the master's opening of the room: a reload opens it again with a larger one. */
  | { type: 'state'; inc: number; view: RoomView }
  | { type: 'ack'; id: string; error: string | null }
  | { type: 'refused'; why: string }
  /** On all, every few seconds: the master is here, and the room is at rev. */
  | { type: 'tick'; inc: number; rev: number }
  /** On all: the master's connection was lost (its will). */
  | { type: 'away'; inc: number }
  /** On all: the master left the room. */
  | { type: 'closed'; inc: number }
  /** The answer to an agent's request: why it was refused, or what it asked for. */
  | { type: 'agentReply'; id: string; error: string | null; result?: unknown }

function randomFrom(alphabet: string, length: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length))
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('')
}

export function newCode(): string {
  return randomFrom(LETTERS, CODE_LENGTH)
}

export function newId(): string {
  return randomFrom('abcdefghijklmnopqrstuvwxyz0123456789', 12)
}

/** How long an agent's request is good for, either way of the master's clock, in ms. */
export const AGENT_REQUEST_LIFE = 10 * 60_000

/** An agent's signature on a request to a room: HMAC-SHA-256 with the room's agent key, in hex. */
export async function signAgent(key: string, code: string, id: string, at: number, body: string): Promise<string> {
  const encoder = new TextEncoder()
  const hmac = await crypto.subtle.importKey('raw', encoder.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const signature = await crypto.subtle.sign('HMAC', hmac, encoder.encode(`${code}\n${id}\n${at}\n${body}`))
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** A room code as typed: upper case, without spaces or dashes. */
export function cleanCode(text: string): string {
  return text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH)
}
