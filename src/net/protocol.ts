// What the master's game and the players' games say to one another through the broker.
//
// The master's game is the server: it holds the room, applies every action, and tells each
// player what they may see of it. Players talk only to the master, never to each other.

import type { Action, RoomView } from '../game/room'

/** Games of another version neither hear nor disturb this one: the version is in every topic. */
export const VERSION = 1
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

/** A room code as typed: upper case, without spaces or dashes. */
export function cleanCode(text: string): string {
  return text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH)
}
