/** A source of uniform random numbers in [0, 1). Only the master's game rolls dice and shuffles decks. */
export type Rng = () => number

export const randomRng: Rng = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32

export interface Roll {
  /** What was rolled, such as "1d4" or "2d6+1". */
  dice: string
  /** Each die's face. */
  rolls: number[]
  total: number
}

/** One die with this many sides: 1 to sides. */
export function die(sides: number, rng: Rng): number {
  return 1 + Math.floor(rng() * sides)
}

/** Rolls a dice expression: "NdM", "NdM+K", "NdM-K", or a plain number. Spaces and brackets around it are ignored. Never below 0. */
export function roll(dice: string | number, rng: Rng): Roll {
  if (typeof dice === 'number') {
    if (Number.isNaN(dice)) throw new Error('Not a number of damage, Block, or healing: NaN.')
    return { dice: String(dice), rolls: [], total: Math.max(0, Math.floor(Math.min(dice, Number.MAX_SAFE_INTEGER))) }
  }
  const text = String(dice).replace(/[\s()]+/g, '')
  const match = /^(\d+)d(\d+)([+-]\d+)?$/.exec(text)
  if (!match) {
    const flat = Number(text)
    if (!Number.isInteger(flat)) throw new Error(`Not a dice expression: ${dice}`)
    return { dice: text, rolls: [], total: Math.max(0, flat) }
  }
  const [, count, sides, bonus] = match
  if (Number(count) > 1000 || Number(sides) < 1) throw new Error(`Not a dice expression: ${dice}`)
  const rolls = Array.from({ length: Number(count) }, () => die(Number(sides), rng))
  return { dice: text, rolls, total: Math.max(0, rolls.reduce((sum, face) => sum + face, 0) + Number(bonus ?? 0)) }
}

/** Shuffles in place (Fisher-Yates) and returns the same array. */
export function shuffle<T>(items: T[], rng: Rng): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[items[i], items[j]] = [items[j], items[i]]
  }
  return items
}
