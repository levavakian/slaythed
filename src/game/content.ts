// The cards, characters, and enemies. Placeholders from human/design.md section 0 for now.

export type CardType = 'attack' | 'skill'
/** Whom a card is played on: an opponent of whoever plays it, or themselves. */
export type CardTarget = 'opponent' | 'self'
export type Effect = { kind: 'damage'; dice: string } | { kind: 'block'; dice: string }

export interface CardDef {
  id: string
  name: string
  type: CardType
  /** Mana it takes to play. */
  cost: number
  target: CardTarget
  effects: Effect[]
}

/** Which procedural portrait a fighter gets (see ui/art.tsx), and in what hue. */
export type Look = 'knight' | 'rogue' | 'mage' | 'slime' | 'horror' | 'maw'

/** A character the players choose, or an enemy the master puts in an encounter. */
export interface FighterDef {
  id: string
  name: string
  maxHp: number
  /** Mana each turn. */
  mana: number
  /** Card ids. */
  deck: string[]
  look: Look
  hue: number
}

export const CARDS: Record<string, CardDef> = {
  attack: { id: 'attack', name: 'Attack', type: 'attack', cost: 1, target: 'opponent', effects: [{ kind: 'damage', dice: '1d4' }] },
  defend: { id: 'defend', name: 'Defend', type: 'skill', cost: 1, target: 'self', effects: [{ kind: 'block', dice: '1d4' }] },
}

const STARTER_DECK = [...Array<string>(5).fill('attack'), ...Array<string>(5).fill('defend')]

export const CHARACTERS: FighterDef[] = [
  { id: 'char-a', name: 'Character A', maxHp: 30, mana: 3, deck: STARTER_DECK, look: 'knight', hue: 205 },
  { id: 'char-b', name: 'Character B', maxHp: 30, mana: 3, deck: STARTER_DECK, look: 'rogue', hue: 150 },
  { id: 'char-c', name: 'Character C', maxHp: 30, mana: 3, deck: STARTER_DECK, look: 'mage', hue: 275 },
]

export const ENEMIES: FighterDef[] = [
  { id: 'enemy-a', name: 'Enemy A', maxHp: 30, mana: 3, deck: STARTER_DECK, look: 'slime', hue: 95 },
  { id: 'enemy-b', name: 'Enemy B', maxHp: 30, mana: 3, deck: STARTER_DECK, look: 'horror', hue: 330 },
  { id: 'enemy-c', name: 'Enemy C', maxHp: 30, mana: 3, deck: STARTER_DECK, look: 'maw', hue: 18 },
]

export function cardDef(id: string): CardDef {
  const card = CARDS[id]
  if (!card) throw new Error(`Unknown card: ${id}`)
  return card
}

export function fighterDef(id: string): FighterDef {
  const def = CHARACTERS.find((c) => c.id === id) ?? ENEMIES.find((e) => e.id === id)
  if (!def) throw new Error(`Unknown character or enemy: ${id}`)
  return def
}

/** A card's rules text. */
export function describe(card: CardDef): string {
  return card.effects
    .map((effect) => (effect.kind === 'damage' ? `Deal ${effect.dice} damage.` : `Gain ${effect.dice} Block.`))
    .join(' ')
}
