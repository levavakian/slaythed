// What cards, statuses, fighters, and resources are, and where the game finds them: the built-in
// ones in content.ts, and the ones an agent adds to a room while it is played (human/design.md
// section 2). Those arrive as JavaScript source, kept in the master's save, and are compiled here.
// Only the master's game compiles and runs them; players' games get only what to show.

import type { CardInstance, Fighter, Status } from './combat.ts'
import { BUILT_IN } from './content.ts'
import type { Game } from './rules.ts'

export type CardType = 'attack' | 'skill' | 'power'
/** Whom a card is played on: nobody (let go of anywhere), a living opponent, a living ally or yourself, anyone living, or someone who is down. */
export type TargetKind = 'none' | 'opponent' | 'ally' | 'any' | 'downed'
export const TARGET_KINDS: TargetKind[] = ['none', 'opponent', 'ally', 'any', 'downed']
export const CARD_TYPES: CardType[] = ['attack', 'skill', 'power']

/** A choice to make when playing a card: one of some options, or points to spread over some parts. */
export type Choice =
  | { kind: 'pick'; title: string; options: { id: string; name: string; text: string }[] }
  | {
      kind: 'spread'
      title: string
      points: number
      parts: { id: string; name: string; base: number }[]
      /** How to show the result, with each part's value in braces, such as "({dice}d{sides})^{power}". */
      formula?: string
    }

/** What was chosen: an option's id, or each part's value (its base plus the points put in it). */
export type Answer = string | Record<string, number>

export interface CardDef {
  id: string
  name: string
  type: CardType
  /** Mana. Cards cost 1 unless they say otherwise (human/design.md section 0). */
  cost?: number
  /** Other resources it takes, such as { prayers: 2 }. */
  costs?: Record<string, number>
  target: TargetKind
  /** Its rules text, as the card shows it. */
  text: string
  /** Goes to the graveyard when played, and at the end of its owner's turn if still in hand (human/glossary.md). */
  ephemeral?: boolean
  /** Goes to the graveyard when played (human/glossary.md). */
  consumable?: boolean
  /** Rolls to hit: the card says so. */
  roll?: boolean
  /** Aimed at its player's enemies, for Suppressing Fire. Cards that target an opponent are, whatever this says. */
  hostile?: boolean
  /** Which picture it has (art.tsx); by its type if none. */
  art?: string
  /** Its own picture instead: an SVG document, drawn in code. It is shown as an image, so scripts in it do not run. */
  svg?: string
  /** Plays itself on a random target at the end of its owner's turn, if still in hand. */
  autoplay?: boolean
  /** Whom it may be played on now, when its target kind is not enough; null when it needs nobody. Must not change anything. */
  targets?(g: Game, me: Fighter, card: CardInstance): Fighter[] | null
  /** Why it cannot be played now, if it cannot. Must not change anything. */
  blocked?(g: Game, me: Fighter, card: CardInstance): string | null | undefined | false
  /** Its mana cost now, when that changes. Must not change anything. */
  costNow?(g: Game, me: Fighter, card: CardInstance): number
  /** What to choose when playing it on this target (null when it needs nobody). Must not change anything. */
  choice?(g: Game, me: Fighter, target: Fighter | null, card: CardInstance): Choice | null | undefined
  /** How this copy looks, when it differs from the card. Must not change anything. */
  face?(g: Game, me: Fighter, card: CardInstance): { name?: string; text?: string; type?: CardType; art?: string } | null | undefined
  play(g: Game, me: Fighter, target: Fighter | null, choice: Answer | null, card: CardInstance): void
}

/**
 * A status on a fighter, and what it does. Hooks get the Game, the fighter who has it (me), and
 * the status itself (s: its stacks, source, data).
 */
export interface StatusDef {
  id: string
  name: string
  /** What it does, as shown on the fighter. */
  text: string | ((s: Status, g: Game) => string)
  /** A boon, rather than a bane. */
  good?: boolean
  /** A second one on the same fighter: adds its stacks (the default), keeps the larger, or stays one. */
  stack?: 'add' | 'max' | 'one'
  /** Not shown on the fighter: a passive, described with its character. */
  hidden?: boolean
  /** When the fight starts, for statuses fighters start with. */
  onStart?(g: Game, me: Fighter, s: Status): void
  onTurnStart?(g: Game, me: Fighter, s: Status): void
  onTurnEnd?(g: Game, me: Fighter, s: Status): void
  /** A bonus to an attack roll that me makes or that is made against me. */
  toHit?(g: Game, me: Fighter, s: Status, attacker: Fighter, target: Fighter): number
  /** The damage me takes instead of this amount. */
  damageTaken?(g: Game, me: Fighter, s: Status, amount: number, from: Fighter | null): number
  /** Who takes the damage me is about to take, and how much each, if it is shared out. */
  share?(g: Game, me: Fighter, s: Status, amount: number, from: Fighter | null): { to: Fighter; amount: number }[] | null | undefined
  /** After me lost HP: not for damage dealt in reaction to damage, which would go back and forth. */
  onDamaged?(g: Game, me: Fighter, s: Status, lost: number, from: Fighter | null): void
  /** After me dealt this much damage to target in one go, before Block. */
  onDealt?(g: Game, me: Fighter, s: Status, target: Fighter, amount: number): void
  /** After an attack roll against me missed. damage() rolls what it would have dealt. */
  onMissed?(g: Game, me: Fighter, s: Status, attacker: Fighter, damage: () => number): void
  /** After me played a card: what it is, on whom, with what was chosen, and the copy played (to play it again, call card.play). */
  onPlayed?(g: Game, me: Fighter, s: Status, card: CardDef, target: Fighter | null, choice: Answer | null, instance: CardInstance): void
  /** Who gets the Threads put on me instead. */
  takesThreads?(g: Game, me: Fighter, s: Status): Fighter | null | undefined
}

export interface FighterDef {
  id: string
  name: string
  /** A companion, such as Anonymouse, comes into the fight with its owner and takes no turns. */
  kind: 'character' | 'enemy' | 'companion'
  level?: number
  maxHp: number
  /** What an attack roll must reach to hit it. */
  ap: number
  /** Added to its attack rolls. */
  attack: number
  /** How many Threads it can hold. */
  cores: number
  /** Mana each turn. */
  mana: number
  /** Other resources, and what each fight starts them at. */
  res?: Record<string, number>
  /** Card ids. */
  deck: string[]
  /** Statuses it starts each fight with: its passives. */
  statuses?: string[]
  companions?: string[]
  /** Which procedural portrait it has (art.tsx), and in what hue. */
  look: string
  hue: number
  /** Its passives, for the character picker. */
  blurb?: string
}

export interface ResourceDef {
  id: string
  name: string
  text: string
}

export interface Content {
  cards: CardDef[]
  statuses: StatusDef[]
}

/** Content an agent added to a room: the source as it was sent, and the ids it defined. */
export interface CustomPack {
  id: string
  source: string
  ids: string[]
  /** Its cards' and statuses' names, to list them without compiling it. */
  names: string[]
  /** When it was added, ms since 1970. */
  at: number
}

/**
 * Compiles a pack's source: JavaScript that ends in `export default` (or `return`) of a card, a
 * status (with kind: 'status'), or a list of them. Throws with what is wrong.
 */
export function compilePack(source: string): Content {
  if (typeof source !== 'string' || !source.trim()) throw new Error('The source is empty.')
  if (source.length > 100_000) throw new Error('The source is too long.')
  const body = /\bexport\s+default\b/.test(source) ? source.replace(/\bexport\s+default\b/, 'return') : source
  let value: unknown
  try {
    value = new Function(body)()
  } catch (error) {
    throw new Error(`It does not run: ${message(error)}`)
  }
  const items = Array.isArray(value) ? value : [value]
  if (items.length === 0 || items.some((item) => typeof item !== 'object' || item === null)) {
    throw new Error('It must `export default` a card, a status (kind: "status"), or a list of them.')
  }
  const content: Content = { cards: [], statuses: [] }
  for (const item of items as Record<string, unknown>[]) {
    if (item.kind === 'status') content.statuses.push(checkStatus(item))
    else content.cards.push(checkCard(item))
  }
  const ids = [...content.cards, ...content.statuses].map((item) => item.id)
  const twice = ids.find((id, i) => ids.indexOf(id) !== i)
  if (twice) throw new Error(`"${twice}" is defined twice.`)
  return content
}

const ID = /^[a-z0-9][a-z0-9-]{0,39}$/

function checkCard(item: Record<string, unknown>): CardDef {
  const where = `Card ${JSON.stringify(item.id ?? item.name ?? '?')}`
  if (typeof item.id !== 'string' || !ID.test(item.id)) throw new Error(`${where}: id must be lower-case letters, figures, and dashes, such as "triple-tap".`)
  if (typeof item.name !== 'string' || !item.name.trim()) throw new Error(`${where}: it needs a name.`)
  if (!CARD_TYPES.includes(item.type as CardType)) throw new Error(`${where}: type must be one of ${CARD_TYPES.join(', ')}.`)
  if (!TARGET_KINDS.includes(item.target as TargetKind)) throw new Error(`${where}: target must be one of ${TARGET_KINDS.join(', ')}.`)
  if (typeof item.text !== 'string') throw new Error(`${where}: it needs its rules text.`)
  if (item.cost !== undefined && !(Number.isInteger(item.cost) && (item.cost as number) >= 0)) throw new Error(`${where}: cost is a whole number of mana.`)
  if (item.costs !== undefined) {
    const costs = item.costs as Record<string, unknown>
    if (typeof costs !== 'object' || costs === null || Object.values(costs).some((n) => !Number.isInteger(n) || (n as number) < 0)) {
      throw new Error(`${where}: costs is an object of whole numbers, such as { prayers: 2 }.`)
    }
  }
  if (item.svg !== undefined && (typeof item.svg !== 'string' || !/^\s*<svg[\s>]/.test(item.svg) || item.svg.length > 20_000)) {
    throw new Error(`${where}: svg is an SVG document, such as '<svg viewBox="0 0 100 64">…</svg>', under 20,000 characters.`)
  }
  if (typeof item.play !== 'function') throw new Error(`${where}: it needs play(g, me, target, choice, card).`)
  for (const hook of ['targets', 'blocked', 'costNow', 'choice', 'face'] as const) {
    if (item[hook] !== undefined && typeof item[hook] !== 'function') throw new Error(`${where}: ${hook} must be a function.`)
  }
  return item as unknown as CardDef
}

const STATUS_HOOKS = ['onStart', 'onTurnStart', 'onTurnEnd', 'toHit', 'damageTaken', 'share', 'onDamaged', 'onDealt', 'onMissed', 'onPlayed', 'takesThreads'] as const

function checkStatus(item: Record<string, unknown>): StatusDef {
  const where = `Status ${JSON.stringify(item.id ?? item.name ?? '?')}`
  if (typeof item.id !== 'string' || !ID.test(item.id)) throw new Error(`${where}: id must be lower-case letters, figures, and dashes.`)
  if (typeof item.name !== 'string' || !item.name.trim()) throw new Error(`${where}: it needs a name.`)
  if (typeof item.text !== 'string' && typeof item.text !== 'function') throw new Error(`${where}: it needs text saying what it does.`)
  if (item.stack !== undefined && !['add', 'max', 'one'].includes(item.stack as string)) throw new Error(`${where}: stack is "add", "max", or "one".`)
  for (const hook of STATUS_HOOKS) {
    if (item[hook] !== undefined && typeof item[hook] !== 'function') throw new Error(`${where}: ${hook} must be a function.`)
  }
  return item as unknown as StatusDef
}

export function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** The built-in content and a room's custom content, by id. A custom card or status replaces a built-in one of the same id. */
export class Library {
  readonly cards = new Map<string, CardDef>()
  readonly statuses = new Map<string, StatusDef>()
  /** The ids that come from custom packs. */
  readonly custom = new Set<string>()
  /** Custom packs that no longer compile, with why. */
  readonly errors: string[] = []

  constructor(packs: CustomPack[]) {
    for (const card of BUILT_IN.cards) this.cards.set(card.id, card)
    for (const status of BUILT_IN.statuses) this.statuses.set(status.id, status)
    for (const pack of packs) {
      try {
        const content = compilePack(pack.source)
        for (const card of content.cards) this.cards.set(card.id, card)
        for (const status of content.statuses) this.statuses.set(status.id, status)
        for (const item of [...content.cards, ...content.statuses]) this.custom.add(item.id)
      } catch (error) {
        this.errors.push(`${pack.names.join(', ')}: ${message(error)}`)
      }
    }
  }

  card(id: string): CardDef {
    return this.cards.get(id) ?? missingCard(id)
  }

  status(id: string): StatusDef {
    return this.statuses.get(id) ?? { id, name: id, text: 'An unknown status: its definition is gone.' }
  }

  fighter(id: string): FighterDef {
    return fighterDef(id)
  }
}

function missingCard(id: string): CardDef {
  return {
    id,
    name: id,
    type: 'skill',
    target: 'none',
    text: 'An unknown card: its definition is gone.',
    blocked: () => 'This card is unknown.',
    play: () => {},
  }
}

export function fighterDef(id: string): FighterDef {
  const def = BUILT_IN.fighters.find((f) => f.id === id)
  if (!def) throw new Error(`Unknown character or enemy: ${id}`)
  return def
}

/** Whether there is a character, enemy, or companion of this id. */
export function isFighter(id: string): boolean {
  return BUILT_IN.fighters.some((f) => f.id === id)
}

export const CHARACTERS: FighterDef[] = BUILT_IN.fighters.filter((f) => f.kind === 'character')
export const ENEMIES: FighterDef[] = BUILT_IN.fighters.filter((f) => f.kind === 'enemy')

const libraries = new Map<string, Library>()

/** The library for a room's custom packs, compiled once for each set of packs. */
export function libraryFor(packs: CustomPack[]): Library {
  const key = packs.map((pack) => pack.source).join('\u0000')
  let library = libraries.get(key)
  if (!library) {
    library = new Library(packs)
    libraries.set(key, library)
    if (libraries.size > 8) libraries.delete(libraries.keys().next().value!)
  }
  return library
}

/** A resource's name, in the singular or plural. */
export function resourceName(id: string, count = 2): string {
  const def = BUILT_IN.resources.find((r) => r.id === id)
  const name = def?.name ?? id.charAt(0).toUpperCase() + id.slice(1)
  return count === 1 && name.endsWith('s') ? name.slice(0, -1) : name
}
