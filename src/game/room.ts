// A room: the players who have joined it, the master's next fight, and the fight going on. The
// master's game holds the one true Room and applies every action to it (net/host.ts); everyone
// else sees only what viewFor() gives them.

import { endTurn, playCard, startCombat, type CardInstance, type Combat, type Entrant, type Fighter } from './combat'
import { CHARACTERS, ENEMIES } from './content'
import type { Rng } from './dice'

export const MAX_SEATS = 8
export const LONGEST_NAME = 20

export interface Seat {
  /** Stays the same for the life of the room: fighters refer to it. */
  id: string
  /** The browser tab that holds the seat now. */
  client: string
  name: string
  characterId: string | null
  online: boolean
}

export interface SetupEnemy {
  key: string
  defId: string
  name: string
}

/** The master's next fight, which the players do not see until it starts. */
export interface Setup {
  enemies: SetupEnemy[]
  /** Who goes when, as "seat:<id>" and "enemy:<key>". Read it through initiativeOrder(). */
  order: string[]
  /** Initiative rolls the master typed in, by the same keys. */
  rolls: Record<string, number>
}

export interface Room {
  code: string
  phase: 'lobby' | 'combat'
  seats: Seat[]
  setup: Setup
  combat: Combat | null
  /** Goes up with every change. */
  rev: number
  /** How many ids have been made, for making the next. */
  made: number
}

export type Actor = { kind: 'master' } | { kind: 'seat'; id: string }
export const MASTER: Actor = { kind: 'master' }

export type Action =
  | { type: 'pickCharacter'; characterId: string }
  | { type: 'addEnemy'; defId: string }
  | { type: 'removeEnemy'; key: string }
  | { type: 'setRoll'; key: string; roll: number | null }
  | { type: 'move'; key: string; by: number }
  | { type: 'removeSeat'; seatId: string }
  | { type: 'startCombat' }
  | { type: 'endCombat' }
  | { type: 'playCard'; fighterId: string; cardUid: string; targetId?: string }
  | { type: 'endTurn'; fighterId: string }

export function newRoom(code: string): Room {
  return { code, phase: 'lobby', seats: [], setup: { enemies: [], order: [], rolls: {} }, combat: null, rev: 1, made: 0 }
}

/** Who goes when in the master's next fight: the order the master set, then whoever has come into it since. */
export function initiativeOrder(room: Room): string[] {
  const keys = [
    ...room.seats.filter((seat) => seat.characterId).map((seat) => `seat:${seat.id}`),
    ...room.setup.enemies.map((enemy) => `enemy:${enemy.key}`),
  ]
  return [...room.setup.order.filter((key) => keys.includes(key)), ...keys.filter((key) => !room.setup.order.includes(key))]
}

/** Whether an actor may play a fighter's cards: a player their own, the master the enemies. */
export function mayPlay(actor: Actor, fighter: Pick<Fighter, 'side' | 'seat'>): boolean {
  return actor.kind === 'master' ? fighter.side === 'enemies' : fighter.seat === actor.id
}

/** Whether an actor may end a fighter's turn: as for playing it, and the master may skip a player who is away. */
export function mayEndTurn(actor: Actor, fighter: Pick<Fighter, 'side' | 'seat'>): boolean {
  return actor.kind === 'master' || mayPlay(actor, fighter)
}

/** Applies one actor's action. The room given is left as it was: this gives the changed one, or why the action was refused. */
export function act(room: Room, actor: Actor, action: Action, rng: Rng): { room: Room; error: string | null } {
  const next = structuredClone(room)
  let error: string | null
  try {
    error = run(next, actor, action, rng)
  } catch {
    error = 'That action makes no sense.'
  }
  if (error) return { room, error }
  next.rev += 1
  return { room: next, error: null }
}

function run(room: Room, actor: Actor, action: Action, rng: Rng): string | null {
  if (action.type === 'playCard' || action.type === 'endTurn') {
    if (!room.combat) return 'There is no fight going on.'
    const fighter = room.combat.fighters.find((f) => f.id === action.fighterId)
    if (!fighter) return 'No such fighter.'
    if (action.type === 'endTurn') return mayEndTurn(actor, fighter) ? endTurn(room.combat, fighter.id, rng) : `${fighter.name} is not yours to play.`
    return mayPlay(actor, fighter) ? playCard(room.combat, fighter.id, action.cardUid, action.targetId, rng) : `${fighter.name} is not yours to play.`
  }

  if (action.type === 'pickCharacter') {
    if (actor.kind !== 'seat') return 'Only players pick characters.'
    if (room.phase !== 'lobby') return 'Characters are picked between fights.'
    const seat = room.seats.find((s) => s.id === actor.id)
    if (!seat) return 'You are not in this room.'
    if (!CHARACTERS.some((c) => c.id === action.characterId)) return 'No such character.'
    seat.characterId = action.characterId
    return null
  }

  if (actor.kind !== 'master') return 'Only the master can do that.'

  if (action.type === 'endCombat') {
    if (room.phase !== 'combat') return 'There is no fight going on.'
    room.phase = 'lobby'
    room.combat = null
    return null
  }
  if (room.phase !== 'lobby') return 'Finish the fight first.'

  const { setup } = room
  switch (action.type) {
    case 'addEnemy': {
      const def = ENEMIES.find((e) => e.id === action.defId)
      if (!def) return 'No such enemy.'
      let name = def.name
      for (let n = 2; setup.enemies.some((e) => e.name === name); n++) name = `${def.name} ${n}`
      setup.enemies.push({ key: `e${++room.made}`, defId: def.id, name })
      return null
    }
    case 'removeEnemy': {
      if (!setup.enemies.some((e) => e.key === action.key)) return 'No such enemy.'
      setup.enemies = setup.enemies.filter((e) => e.key !== action.key)
      delete setup.rolls[`enemy:${action.key}`]
      return null
    }
    case 'setRoll': {
      const order = initiativeOrder(room)
      if (!order.includes(action.key)) return 'No such combatant.'
      if (action.roll === null) delete setup.rolls[action.key]
      else if (Number.isFinite(action.roll)) setup.rolls[action.key] = action.roll
      else return 'Initiative is a number.'
      // Highest roll first and those without one last; ties stay as they were.
      const rank = (key: string) => setup.rolls[key] ?? -Infinity
      setup.order = order.map((key, i) => ({ key, i })).sort((a, b) => rank(b.key) - rank(a.key) || a.i - b.i).map(({ key }) => key)
      return null
    }
    case 'move': {
      const order = initiativeOrder(room)
      const from = order.indexOf(action.key)
      const to = from + Math.sign(action.by)
      if (from < 0 || to < 0 || to >= order.length) return 'It cannot move that way.'
      ;[order[from], order[to]] = [order[to], order[from]]
      setup.order = order
      return null
    }
    case 'removeSeat': {
      const seat = room.seats.find((s) => s.id === action.seatId)
      if (!seat) return 'No such player.'
      if (seat.online) return `${seat.name} is still here.`
      room.seats = room.seats.filter((s) => s !== seat)
      delete setup.rolls[`seat:${seat.id}`]
      return null
    }
    case 'startCombat': {
      const entrants = initiativeOrder(room).map((key) => entrant(room, key))
      if (!entrants.some((e) => e.side === 'party')) return 'Nobody has chosen a character yet.'
      if (!entrants.some((e) => e.side === 'enemies')) return 'Add at least one enemy.'
      room.combat = startCombat(entrants, rng)
      room.phase = 'combat'
      return null
    }
  }
}

function entrant(room: Room, key: string): Entrant {
  const [kind, id] = key.split(':')
  if (kind === 'seat') {
    const seat = room.seats.find((s) => s.id === id)!
    return { id: key, side: 'party', defId: seat.characterId!, name: seat.name, seat: seat.id }
  }
  const enemy = room.setup.enemies.find((e) => e.key === id)!
  return { id: key, side: 'enemies', defId: enemy.defId, name: enemy.name, seat: null }
}

/**
 * A player's tab says it is here, under a name. A seat belongs to a name: the tab gets the seat of
 * that name, taking it from whichever tab had it (so a player can come back from another tab or
 * device), or a new seat.
 */
export function arrive(room: Room, client: string, name: string): { room: Room; seat: Seat; ousted: string | null } | { error: string } {
  const trimmed = String(name).trim().slice(0, LONGEST_NAME)
  if (!trimmed) return { error: 'Choose a name first.' }
  const held = room.seats.find((s) => s.name.toLowerCase() === trimmed.toLowerCase())
  if (held?.client === client && held.online) return { room, seat: held, ousted: null }
  if (!held && room.seats.length >= MAX_SEATS) return { error: 'This room is full.' }

  const next = structuredClone(room)
  let seat = next.seats.find((s) => s.id === held?.id)
  const ousted = seat && seat.client !== client ? seat.client : null
  if (seat) {
    seat.client = client
    seat.online = true
  } else {
    seat = { id: `s${++next.made}`, client, name: trimmed, characterId: null, online: true }
    next.seats.push(seat)
  }
  next.rev += 1
  return { room: next, seat, ousted }
}

/** A player's tab has gone. Its seat stays, to come back to. */
export function depart(room: Room, client: string): Room {
  if (!room.seats.some((s) => s.client === client && s.online)) return room
  const next = structuredClone(room)
  for (const seat of next.seats) if (seat.client === client) seat.online = false
  next.rev += 1
  return next
}

/** Everyone is away until they say otherwise, as when the master's game opens the room again. */
export function everyoneAway(room: Room): Room {
  return room.seats.reduce((r, seat) => depart(r, seat.client), room)
}

export interface FighterView extends Omit<Fighter, 'hand' | 'draw' | 'discard'> {
  /** Null for whoever may not see it. */
  hand: CardInstance[] | null
  handCount: number
  drawCount: number
  discardCount: number
}

export interface CombatView extends Omit<Combat, 'fighters'> {
  fighters: FighterView[]
}

export type SeatView = Omit<Seat, 'client'>

/** What one actor may see of a room: the master sees every hand; a player sees their own. Nobody else sees the master's setup. */
export interface RoomView {
  code: string
  phase: Room['phase']
  rev: number
  /** The viewer's seat; null for the master. */
  you: string | null
  seats: SeatView[]
  combat: CombatView | null
}

export function viewFor(room: Room, viewer: Actor): RoomView {
  return {
    code: room.code,
    phase: room.phase,
    rev: room.rev,
    you: viewer.kind === 'seat' ? viewer.id : null,
    seats: room.seats.map(({ client: _client, ...seat }) => seat),
    combat: room.combat && {
      ...room.combat,
      fighters: room.combat.fighters.map(({ hand, draw, discard, ...fighter }) => ({
        ...fighter,
        hand: viewer.kind === 'master' || fighter.seat === viewer.id ? hand : null,
        handCount: hand.length,
        drawCount: draw.length,
        discardCount: discard.length,
      })),
    },
  }
}
