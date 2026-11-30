// One fight, under Slay the Spire's rules, except that fighters take their turns one at a time in
// the initiative order the master set (human/design.md section 0).

import { cardDef, fighterDef } from './content'
import { roll, shuffle, type Rng, type Roll } from './dice'

export type Side = 'party' | 'enemies'

/** One copy of a card in a fighter's deck, for one fight. */
export interface CardInstance {
  /** Unique within the fight. */
  uid: string
  cardId: string
}

export interface Fighter {
  /** The key the master's initiative list has it under: "seat:<id>" or "enemy:<key>". */
  id: string
  side: Side
  /** Which character or enemy it is (content.ts). */
  defId: string
  name: string
  /** The seat of the player who plays it; null for the master's enemies. */
  seat: string | null
  hp: number
  maxHp: number
  block: number
  mana: number
  maxMana: number
  hand: CardInstance[]
  /** Its last card is the top of the pile. */
  draw: CardInstance[]
  discard: CardInstance[]
}

export interface LogEntry {
  /** Counts up through the fight. */
  n: number
  text: string
}

export interface Combat {
  fighters: Fighter[]
  /** Fighter ids, in initiative order. */
  order: string[]
  /** The index in order of whoever is taking their turn. */
  turn: number
  round: number
  /** The latest entries only. */
  log: LogEntry[]
  /** The side left standing, once the fight is over. */
  winner: Side | null
}

/** Someone who goes into a fight. */
export type Entrant = Pick<Fighter, 'id' | 'side' | 'defId' | 'name' | 'seat'>

export const HAND_SIZE = 5
export const MAX_HAND = 10
const LOG_KEPT = 100

/** Starts a fight in which the entrants go in the order given, and begins the first one's turn. */
export function startCombat(entrants: Entrant[], rng: Rng): Combat {
  const fighters = entrants.map((entrant): Fighter => {
    const def = fighterDef(entrant.defId)
    const deck = def.deck.map((cardId, i) => ({ uid: `${entrant.id}#${i}`, cardId }))
    return { ...entrant, hp: def.maxHp, maxHp: def.maxHp, block: 0, mana: 0, maxMana: def.mana, hand: [], draw: shuffle(deck, rng), discard: [] }
  })
  const combat: Combat = { fighters, order: entrants.map((entrant) => entrant.id), turn: 0, round: 1, log: [], winner: null }
  note(combat, 'Round 1.')
  beginTurn(combat, rng)
  return combat
}

export function activeFighter(combat: Combat): Fighter {
  return fighterById(combat, combat.order[combat.turn])!
}

/** Plays a card from the hand of the fighter whose turn it is. Returns why it cannot be played, or null. */
export function playCard(combat: Combat, fighterId: string, cardUid: string, targetId: string | undefined, rng: Rng): string | null {
  const fighter = activeFighter(combat)
  const refusal = refuseTurn(combat, fighter, fighterId)
  if (refusal) return refusal
  const index = fighter.hand.findIndex((card) => card.uid === cardUid)
  if (index < 0) return 'That card is not in hand.'
  const card = cardDef(fighter.hand[index].cardId)
  if (fighter.mana < card.cost) return 'Not enough mana.'
  const target = card.target === 'self' ? fighter : fighterById(combat, targetId)
  if (!target || (card.target === 'opponent' && (target.side === fighter.side || target.hp <= 0))) return 'Choose an opponent to target.'

  fighter.mana -= card.cost
  fighter.discard.push(...fighter.hand.splice(index, 1))
  const outcomes = card.effects.map((effect) => {
    const result = roll(effect.dice, rng)
    if (effect.kind === 'block') {
      target.block += result.total
      return `${rolled(result)}: +${result.total} Block`
    }
    const blocked = Math.min(target.block, result.total)
    target.block -= blocked
    target.hp = Math.max(0, target.hp - (result.total - blocked))
    return `${rolled(result)}: ${blocked ? `${blocked} blocked, ` : ''}${result.total - blocked} damage`
  })
  note(combat, `${fighter.name} plays ${card.name}${target === fighter ? '' : ` on ${target.name}`} (${outcomes.join('; ')}).`)
  if (target.hp <= 0) note(combat, target.side === 'enemies' ? `${target.name} is defeated.` : `${target.name} falls.`)
  settle(combat)
  return null
}

/** Ends the turn of the fighter whose turn it is: its hand and unspent mana go, and the next one standing begins theirs. */
export function endTurn(combat: Combat, fighterId: string, rng: Rng): string | null {
  const fighter = activeFighter(combat)
  const refusal = refuseTurn(combat, fighter, fighterId)
  if (refusal) return refusal
  fighter.discard.push(...fighter.hand.splice(0))
  fighter.mana = 0
  do {
    combat.turn += 1
    if (combat.turn === combat.order.length) {
      combat.turn = 0
      combat.round += 1
      note(combat, `Round ${combat.round}.`)
    }
  } while (activeFighter(combat).hp <= 0)
  beginTurn(combat, rng)
  return null
}

function fighterById(combat: Combat, id: string | undefined): Fighter | undefined {
  return combat.fighters.find((fighter) => fighter.id === id)
}

function refuseTurn(combat: Combat, active: Fighter, fighterId: string): string | null {
  if (combat.winner) return 'The fight is over.'
  if (active.id !== fighterId) return `It is ${active.name}'s turn.`
  return null
}

/** Block from the last turn is lost, mana refills, and five cards are drawn, reshuffling the discard pile when the draw pile runs out. */
function beginTurn(combat: Combat, rng: Rng) {
  const fighter = activeFighter(combat)
  fighter.block = 0
  fighter.mana = fighter.maxMana
  for (let drawn = 0; drawn < HAND_SIZE && fighter.hand.length < MAX_HAND; drawn++) {
    if (fighter.draw.length === 0) {
      if (fighter.discard.length === 0) break
      fighter.draw = shuffle(fighter.discard.splice(0), rng)
    }
    fighter.hand.push(fighter.draw.pop()!)
  }
  note(combat, `${fighter.name}'s turn.`)
}

function settle(combat: Combat) {
  const standing = (side: Side) => combat.fighters.some((fighter) => fighter.side === side && fighter.hp > 0)
  if (standing('party') && standing('enemies')) return
  combat.winner = standing('party') ? 'party' : 'enemies'
  note(combat, combat.winner === 'party' ? 'Victory! Every enemy is defeated.' : 'Defeat. The whole party has fallen.')
}

function rolled(result: Roll): string {
  return `${result.dice} rolled ${result.total}${result.rolls.length > 1 ? ` [${result.rolls.join(', ')}]` : ''}`
}

function note(combat: Combat, text: string) {
  combat.log.push({ n: (combat.log.at(-1)?.n ?? 0) + 1, text })
  if (combat.log.length > LOG_KEPT) combat.log.splice(0, combat.log.length - LOG_KEPT)
}
