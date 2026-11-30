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

/** Rolls a dice expression: "NdM", "NdM+K", "NdM-K", or a plain number. */
export function roll(dice: string, rng: Rng): Roll {
  const match = /^(\d+)d(\d+)([+-]\d+)?$/.exec(dice.replace(/\s+/g, ''))
  if (!match) {
    const flat = Number(dice)
    if (!Number.isInteger(flat)) throw new Error(`Not a dice expression: ${dice}`)
    return { dice, rolls: [], total: flat }
  }
  const [, count, sides, bonus] = match
  const rolls = Array.from({ length: Number(count) }, () => 1 + Math.floor(rng() * Number(sides)))
  return { dice, rolls, total: Math.max(0, rolls.reduce((sum, face) => sum + face, 0) + Number(bonus ?? 0)) }
}

/** Shuffles in place (Fisher-Yates) and returns the same array. */
export function shuffle<T>(items: T[], rng: Rng): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[items[i], items[j]] = [items[j], items[i]]
  }
  return items
}
