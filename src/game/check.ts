// Tries out cards and statuses before they reach a room: each card played by a fighter of each
// side that can play it, on each of its targets, then a round of turns; each status put on every
// fighter, who then attack and play out two rounds. What fails is reported, so that an agent's
// mistakes are found before anyone at the table plays the card.

import { endTurn, startCombat, type Combat, type Entrant } from './combat.ts'
import type { Rng } from './dice.ts'
import { compilePack, libraryFor, message, type CustomPack, type Library } from './library.ts'
import { Game } from './rules.ts'

/**
 * Compiles an agent's cards and statuses and tries them out, with the packs a room has already.
 * Returns the pack, and the room's packs with it: in place of any pack whose every card and status
 * it defines again, so that a fixed card replaces the one it fixes. Throws with what is wrong.
 */
export function checkPack(source: string, packs: CustomPack[], id: string): { pack: CustomPack; packs: CustomPack[] } {
  const content = compilePack(source)
  const items = [...content.cards, ...content.statuses]
  const pack: CustomPack = { id, source, ids: items.map((item) => item.id), names: items.map((item) => item.name), at: Date.now() }
  const next = [...packs.filter((old) => !old.ids.every((oldId) => pack.ids.includes(oldId))), pack]
  const problems = tryOut(libraryFor(next), pack.ids)
  if (problems.length) throw new Error(`It failed when tried out. ${problems.slice(0, 4).join(' ')}`)
  return { pack, packs: next }
}

/** A fight with every character and enemy, sides taking turns. */
const ENTRANTS: Entrant[] = [
  { id: 'seat:a', side: 'party', defId: 'sauren', name: 'Sauren', seat: 'a' },
  { id: 'enemy:b', side: 'enemies', defId: 'bodymod-1', name: 'Bodymod', seat: null },
  { id: 'seat:c', side: 'party', defId: 'kelvin', name: 'Kelvin', seat: 'c' },
  { id: 'enemy:d', side: 'enemies', defId: 'seeber-1', name: 'Seeber', seat: null },
  { id: 'seat:e', side: 'party', defId: 'levitica', name: 'Levitica', seat: 'e' },
  { id: 'enemy:f', side: 'enemies', defId: 'vc-1', name: 'VC', seat: null },
  { id: 'enemy:g', side: 'enemies', defId: 'sewer-christian-1', name: 'Sewer Christian', seat: null },
]

/** The same numbers on every run (mulberry32). */
function seeded(seed: number): Rng {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32
  }
}

/** Tries out the cards and statuses of these ids, as the library has them. Returns what went wrong, if anything. */
export function tryOut(lib: Library, ids: string[]): string[] {
  /** Each error once, with where it first came up. */
  const problems = new Map<string, string>()
  const problem = (where: string, error: unknown) => {
    if (!problems.has(message(error))) problems.set(message(error), where)
  }
  const rng = seeded(7)
  const base = startCombat(ENTRANTS, lib, rng)

  for (const id of ids.filter((id) => lib.cards.has(id))) {
    const def = lib.card(id)
    for (const playerId of ['seat:a', 'seat:e', 'enemy:b', 'enemy:d']) {
      const probe = setUp(structuredClone(base), lib, rng, playerId, id)
      let targets: string[] | null
      try {
        if (probe.g.whyNot(probe.me, probe.card)) continue
        targets = probe.g.targetsOf(probe.me, probe.card)?.map((f) => f.id) ?? null
        def.face?.(probe.g, probe.me, probe.card)
      } catch (error) {
        problem(`${def.name}, in ${probe.me.name}'s hand`, error)
        continue
      }
      for (const targetId of targets === null ? [null] : targets.slice(0, 4)) {
        const { g, me, card } = setUp(structuredClone(base), lib, rng, playerId, id)
        const target = targetId === null ? null : g.fighter(targetId)!
        try {
          const spec = def.choice?.(g, me, target, card) ?? null
          g.play(me, card, target, spec ? g.randomAnswer(spec) : null)
          for (let i = 0; i <= ENTRANTS.length && !g.combat.winner; i++) endTurn(g, g.active.id)
          kept(g.combat)
        } catch (error) {
          problem(`${def.name}, played by ${me.name}${target ? ` on ${target.name}` : ''}`, error)
        }
      }
    }
  }

  for (const id of ids.filter((id) => lib.statuses.has(id))) {
    const def = lib.status(id)
    try {
      const combat = structuredClone(base)
      const g = new Game(combat, lib, rng)
      for (const f of combat.fighters) {
        const s = g.addStatus(f, id, { stacks: 2, source: g.opponents(f)[0], until: g.active })
        def.onStart?.(g, f, s)
      }
      const [ally, enemy] = [g.fighter('seat:a')!, g.fighter('enemy:b')!]
      g.attack(ally, enemy, '1d6')
      g.attack(enemy, ally, '1d6')
      g.damage(enemy, ally, 2)
      g.addThreads(ally, enemy, 1)
      for (let i = 0; i < ENTRANTS.length * 2 && !combat.winner; i++) {
        const me = g.active
        for (const card of [...me.hand]) if (!combat.winner) g.autoplay(me, card)
        if (!combat.winner) endTurn(g, me.id)
      }
      kept(combat)
    } catch (error) {
      problem(`Status ${def.name}`, error)
    }
  }
  return [...problems].map(([error, where]) => `${where}: ${error}`)
}

/** A fight in which it is this fighter's turn, with plenty of mana and resources, and this card in hand. */
function setUp(combat: Combat, lib: Library, rng: Rng, playerId: string, cardId: string) {
  const g = new Game(combat, lib, rng)
  const me = g.fighter(playerId)!
  combat.turn = combat.order.indexOf(playerId)
  me.mana = 99
  for (const what of Object.keys(lib.card(cardId).costs ?? {})) me.res[what] = 99
  me.hand = me.hand.slice(0, 5)
  const card = g.addCard(me, cardId, 'hand')
  return { g, me, card }
}

/** Throws unless the fight can be saved: statuses and cards may hold only plain data. */
function kept(combat: Combat) {
  try {
    structuredClone(combat)
  } catch {
    throw new Error('It left something in the fight that cannot be saved, such as a function. Keep only plain data in data.')
  }
}
