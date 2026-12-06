// One fight, under Slay the Spire's rules, except that fighters take their turns one at a time in
// the initiative order the master set (human/design.md section 0). What the cards and statuses do
// is in content.ts (and in a room's custom content), written against the Game in rules.ts.
//
// Every fighter holds a hand between turns: it draws its next one as its turn ends, so that cards
// such as Honeypot can copy a card from an enemy's hand while it waits for its turn.

import type { Rng } from './dice.ts'
import { message, type CardDef, type CardType, type Choice, type Library } from './library.ts'
import { Game, HAND_SIZE } from './rules.ts'

export type Side = 'party' | 'enemies'

/** One copy of a card, for one fight. */
export interface CardInstance {
  /** Unique within the fight. */
  uid: string
  cardId: string
  /** What a card made in the fight was made with, such as the enemies a Replyguy is for. */
  data?: Record<string, unknown>
}

export interface Status {
  /** Its definition's id. */
  id: string
  stacks: number
  /** Tells apart statuses of one kind on one fighter. */
  key?: string
  /** The fighter who put it there. */
  source?: string
  /** It ends when this fighter's next turn begins. */
  until?: string
  data?: Record<string, unknown>
}

export interface Fighter {
  /** "seat:<id>" or "enemy:<key>", as in the master's initiative list; a companion's is its owner's, then "/" and its kind. */
  id: string
  side: Side
  /** Which character, enemy, or companion it is (content.ts). */
  defId: string
  name: string
  /** The seat of the player who plays it; null for the master's enemies. */
  seat: string | null
  /** For a companion such as Anonymouse: the fighter it came with. It takes no turns, and acts through its owner's cards. */
  owner?: string
  hp: number
  maxHp: number
  block: number
  /** What an attack roll must reach to hit it. */
  ap: number
  /** Added to its attack rolls. */
  attack: number
  /** How many Threads it can hold. */
  cores: number
  mana: number
  maxMana: number
  /** Resources other than mana, such as tweets and prayers. They are kept from turn to turn. */
  res: Record<string, number>
  statuses: Status[]
  hand: CardInstance[]
  /** Its last card is the top of the pile. */
  draw: CardInstance[]
  discard: CardInstance[]
  /** Cards gone for the rest of the fight (human/glossary.md). */
  graveyard: CardInstance[]
}

export interface LogEntry {
  /** Counts up through the fight. */
  n: number
  text: string
}

/** Something to show over a fighter for a moment, counted up through the fight. A roll's amount is the d20's face, and its text Hit, Miss, or Critical!. */
export interface Fx {
  n: number
  at: string
  kind: 'damage' | 'heal' | 'block' | 'roll' | 'status' | 'mana'
  amount?: number
  text?: string
}

export interface Combat {
  /** In the order the field shows them: by turn order, each with its companions after it. */
  fighters: Fighter[]
  /** The ids of the fighters who take turns, in initiative order. */
  order: string[]
  /** The index in order of whoever is taking their turn. */
  turn: number
  round: number
  /** The latest entries only. */
  log: LogEntry[]
  fx: Fx[]
  /** The side left standing, once the fight is over. */
  winner: Side | null
  /** How many cards have been made in the fight, for their uids. */
  made: number
}

/** Someone who goes into a fight. */
export type Entrant = Pick<Fighter, 'id' | 'side' | 'defId' | 'name' | 'seat'>

/** Starts a fight in which the entrants go in the order given: each draws a hand, and the first begins its turn. */
export function startCombat(entrants: Entrant[], lib: Library, rng: Rng): Combat {
  const combat: Combat = { fighters: [], order: entrants.map((e) => e.id), turn: 0, round: 1, log: [], fx: [], winner: null, made: 0 }
  const g = new Game(combat, lib, rng)
  for (const entrant of entrants) {
    combat.fighters.push(newFighter(g, entrant))
    for (const companion of lib.fighter(entrant.defId).companions ?? []) {
      const def = lib.fighter(companion)
      combat.fighters.push({ ...newFighter(g, { ...entrant, id: `${entrant.id}/${companion}`, defId: companion, name: def.name }), owner: entrant.id })
    }
  }
  g.log('Round 1.')
  for (const f of combat.fighters) for (const s of [...f.statuses]) lib.status(s.id).onStart?.(g, f, s)
  for (const f of combat.fighters) g.draw(f, HAND_SIZE)
  beginTurn(g)
  return combat
}

function newFighter(g: Game, entrant: Entrant): Fighter {
  const def = g.lib.fighter(entrant.defId)
  const deck = def.deck.map((cardId, i) => ({ uid: `${entrant.id}#${i}`, cardId }))
  return {
    ...entrant,
    hp: def.maxHp,
    maxHp: def.maxHp,
    block: 0,
    ap: def.ap,
    attack: def.attack,
    cores: def.cores,
    mana: 0,
    maxMana: def.mana,
    res: { ...def.res },
    statuses: (def.statuses ?? []).map((id) => ({ id, stacks: 1 })),
    hand: [],
    draw: g.shuffle(deck),
    discard: [],
    graveyard: [],
  }
}

/** Whom a card may go to, as a player would say it, such as "an enemy" or "yourself or an ally". */
export function targetPhrase(me: Pick<Fighter, 'id' | 'side'>, allowed: Pick<Fighter, 'id' | 'side' | 'hp'>[]): string {
  if (allowed.length && allowed.every((f) => f.hp <= 0)) return 'someone who is down'
  if (allowed.every((f) => f.side !== me.side)) return me.side === 'party' ? 'an enemy' : 'one of the party'
  if (allowed.every((f) => f.side === me.side)) return allowed.some((f) => f.id === me.id) ? 'yourself or an ally' : 'an ally'
  return 'someone'
}

/** Plays a card from the hand of the fighter whose turn it is, on a target, with what was chosen for it. Returns why it cannot be played, or null. */
export function playCard(g: Game, fighterId: string, cardUid: string, targetId: string | undefined, answer: unknown): string | null {
  const me = g.active
  const refusal = refuseTurn(g, fighterId)
  if (refusal) return refusal
  const card = me.hand.find((c) => c.uid === cardUid)
  if (!card) return 'That card is not in hand.'
  const why = g.whyNot(me, card)
  if (why) return why
  const def = g.lib.card(card.cardId)
  const allowed = g.targetsOf(me, card)
  const target = allowed ? allowed.find((f) => f.id === targetId) : null
  if (target === undefined) return `Choose ${targetPhrase(me, allowed!)} to play ${g.faceName(me, card)} on.`
  const spec = def.choice?.(g, me, target, card) ?? null
  const choice = spec ? g.checkAnswer(spec, answer) : null
  if (spec && choice === null) return `${spec.title}: choose first.`
  g.play(me, card, target, choice)
  passIfDown(g)
  return null
}

/** Whoever goes down on their own turn, as to Trojan's answer or their own Loopback, can do no more: the turn passes on. */
function passIfDown(g: Game) {
  if (!g.combat.winner && g.active.hp <= 0) endTurn(g, g.active.id)
}

/** Ends the turn of the fighter whose turn it is: cards that play themselves play, the hand goes, the next hand is drawn, and the next one standing begins their turn. */
export function endTurn(g: Game, fighterId: string): string | null {
  const refusal = refuseTurn(g, fighterId)
  if (refusal) return refusal
  const me = g.active
  for (const s of [...me.statuses]) if (me.statuses.includes(s)) g.lib.status(s.id).onTurnEnd?.(g, me, s)
  for (const card of [...me.hand]) {
    if (!g.combat.winner && g.lib.card(card.cardId).autoplay) g.autoplay(me, card, true)
  }
  g.settle()
  if (g.combat.winner) return null
  me.mana = 0
  g.redraw(me)
  advance(g)
  return null
}

/** Puts copies of a card in a fighter's hand or piles: the master's, or an agent's, gift. fighter is its id or name. */
export function giveCard(g: Game, fighter: string, cardId: string, to: 'hand' | 'draw' | 'discard', count: number): string | null {
  const f = g.fighter(fighter) ?? g.fighters.find((x) => x.name.toLowerCase() === String(fighter).trim().toLowerCase())
  if (!f) return `There is nobody called "${fighter}" in this fight.`
  if (!g.lib.cards.has(cardId)) return `There is no card "${cardId}".`
  if (!['hand', 'draw', 'discard'].includes(to)) return 'Give it to the hand, the draw pile, or the discard pile.'
  if (!Number.isInteger(count) || count < 1 || count > 10) return 'Give 1 to 10 copies.'
  for (let i = 0; i < count; i++) g.addCard(f, cardId, to)
  const name = g.lib.card(cardId).name
  g.log(`The master gives ${f.name} ${count === 1 ? `a ${name}` : `${count} ${name}`}${to === 'hand' ? '' : to === 'draw' ? ', shuffled into the draw pile' : ', on the discard pile'}.`)
  return null
}

function refuseTurn(g: Game, fighterId: string): string | null {
  if (g.combat.winner) return 'The fight is over.'
  if (g.active.id !== fighterId) return `It is ${g.active.name}'s turn.`
  return null
}

/** The next one standing begins their turn. Statuses that last until a fighter's next turn end as its place comes round, whether or not it is up to take it. */
function advance(g: Game) {
  const { combat } = g
  for (let step = 0; step < combat.order.length * 2; step++) {
    combat.turn += 1
    if (combat.turn >= combat.order.length) {
      combat.turn = 0
      combat.round += 1
      g.log(`Round ${combat.round}.`)
    }
    g.expire(g.active)
    if (g.active.hp > 0) break
  }
  beginTurn(g)
}

/** Block from the last turn is lost, mana refills, and the fighter's statuses have their say. */
function beginTurn(g: Game) {
  const me = g.active
  me.block = 0
  me.mana = me.maxMana
  g.log(`${me.name}'s turn.`)
  for (const s of [...me.statuses]) if (me.statuses.includes(s)) g.lib.status(s.id).onTurnStart?.(g, me, s)
  g.settle()
  passIfDown(g)
}

/** How a card looks: in a hand, or in a deck shown before a fight. */
export interface CardFaceInfo {
  name: string
  type: CardType
  /** Mana. */
  cost: number
  /** Other resources it takes. */
  costs: Record<string, number>
  text: string
  /** Attack roll, Ephemeral, Consumable, Plays itself. */
  keywords: string[]
  art: string
  /** Its own picture, an SVG document, for a card an agent drew. */
  svg?: string
  /** From the room's custom content. */
  custom?: boolean
}

/** A card in a fighter's hand, as whoever may see it sees it. */
export interface CardView extends CardFaceInfo {
  uid: string
  cardId: string
  /** Whom it may be played on now; null when it needs nobody, so it is let go of anywhere. */
  targets: string[] | null
  /** Why it cannot be played now, other than mana. */
  blocked: string | null
  /** What to choose when playing it: for a card that needs nobody, and by target for one that does. */
  choice?: Choice
  choiceFor?: Record<string, Choice>
}

export function keywordsOf(def: CardDef): string[] {
  return [def.roll && 'Attack roll', def.ephemeral && 'Ephemeral', def.consumable && 'Consumable', def.autoplay && 'Plays itself'].filter((k): k is string => !!k)
}

/** A built-in card's face, as its definition has it. */
export function faceOf(def: CardDef): CardFaceInfo {
  const face: CardFaceInfo = { name: def.name, type: def.type, cost: def.cost ?? 1, costs: def.costs ?? {}, text: def.text, keywords: keywordsOf(def), art: def.art ?? def.type }
  if (def.svg) face.svg = def.svg
  return face
}

/** A card in me's hand, for the view of whoever may see it. Custom cards' hooks that fail show the card as blocked, rather than breaking the view. */
export function cardView(g: Game, me: Fighter, card: CardInstance): CardView {
  const def = g.lib.card(card.cardId)
  const face = safely(() => def.face?.(g, me, card), null) ?? {}
  const targets = safely(() => g.targetsOf(me, card), [])
  const view: CardView = {
    ...faceOf(def),
    uid: card.uid,
    cardId: card.cardId,
    name: face.name ?? def.name,
    type: face.type ?? def.type,
    cost: safely(() => g.costOf(me, card), def.cost ?? 1),
    text: face.text ?? def.text,
    art: face.art ?? def.art ?? def.type,
    targets: targets && targets.map((f) => f.id),
    blocked: safely(() => g.whyNot(me, card, false), 'This card is broken:'),
  }
  if (def.choice) {
    if (targets) {
      const choiceFor: Record<string, Choice> = {}
      for (const target of targets) {
        const spec = safely(() => def.choice!(g, me, target, card), null)
        if (spec) choiceFor[target.id] = spec
      }
      view.choiceFor = choiceFor
    } else {
      const spec = safely(() => def.choice!(g, me, null, card), null)
      if (spec) view.choice = spec
    }
  }
  if (g.lib.custom.has(def.id)) view.custom = true
  return view
}

/** A status on a fighter, as everyone sees it. */
export interface StatusView {
  id: string
  name: string
  stacks: number
  /** Whether to show its stacks: not for a status that is one or none. */
  counted: boolean
  text: string
  good: boolean
  /** Whose next turn it ends at. */
  until: string | null
}

export function statusView(g: Game, s: Status): StatusView | null {
  const def = g.lib.status(s.id)
  if (def.hidden) return null
  const text = typeof def.text === 'function' ? safely(() => (def.text as (s: Status, g: Game) => string)(s, g), def.name) : def.text
  return { id: s.id, name: def.name, stacks: s.stacks, counted: def.stack !== 'one', text, good: !!def.good, until: (s.until && g.fighter(s.until)?.name) ?? null }
}

function safely<T>(run: () => T, otherwise: T): T {
  try {
    return run()
  } catch (error) {
    if (typeof otherwise === 'string') return `${otherwise} ${message(error)}` as T
    return otherwise
  }
}
