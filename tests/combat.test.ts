import { describe, expect, it } from 'vitest'
import { activeFighter, endTurn, playCard, startCombat, type Combat, type Entrant } from '../src/game/combat'

/** Every d4 rolls a 3, and every deck is shuffled the same way. */
const rng = () => 0.5

const ann: Entrant = { id: 'seat:s1', side: 'party', defId: 'char-a', name: 'Ann', seat: 's1' }
const slime: Entrant = { id: 'enemy:e1', side: 'enemies', defId: 'enemy-a', name: 'Slime', seat: null }
const maw: Entrant = { id: 'enemy:e2', side: 'enemies', defId: 'enemy-c', name: 'Maw', seat: null }

const fighter = (combat: Combat, id: string) => combat.fighters.find((f) => f.id === id)!

/** A card of the kind asked for, from the hand of the fighter given. */
function card(combat: Combat, id: string, cardId: string): string {
  const found = fighter(combat, id).hand.find((c) => c.cardId === cardId)
  if (!found) throw new Error(`${id} has no ${cardId} in hand`)
  return found.uid
}

describe('combat', () => {
  it('gives turns one at a time in initiative order, skipping the fallen, and counts rounds', () => {
    const combat = startCombat([slime, ann, maw], rng)
    expect(activeFighter(combat).id).toBe('enemy:e1')
    expect(endTurn(combat, 'seat:s1', rng)).toBe("It is Slime's turn.")
    expect(playCard(combat, 'seat:s1', 'seat:s1#0', 'enemy:e1', rng)).toBe("It is Slime's turn.")

    expect(endTurn(combat, 'enemy:e1', rng)).toBeNull()
    expect(activeFighter(combat).id).toBe('seat:s1')
    fighter(combat, 'enemy:e2').hp = 0
    expect(endTurn(combat, 'seat:s1', rng)).toBeNull()
    expect([activeFighter(combat).id, combat.round]).toEqual(['enemy:e1', 2])
  })

  it('draws five cards and refills mana each turn, discards the hand at its end, and reshuffles the discard pile into an empty draw pile', () => {
    const combat = startCombat([ann, slime], rng)
    const knight = fighter(combat, 'seat:s1')
    const piles = () => [knight.mana, knight.hand.length, knight.draw.length, knight.discard.length]
    expect(piles()).toEqual([3, 5, 5, 0])
    playCard(combat, 'seat:s1', card(combat, 'seat:s1', 'defend'), undefined, rng)
    expect(piles()).toEqual([2, 4, 5, 1])
    endTurn(combat, 'seat:s1', rng)
    expect(piles()).toEqual([0, 0, 5, 5])
    endTurn(combat, 'enemy:e1', rng)
    expect(piles()).toEqual([3, 5, 0, 5])
    endTurn(combat, 'seat:s1', rng)
    endTurn(combat, 'enemy:e1', rng)
    expect(piles()).toEqual([3, 5, 5, 0])
    expect(new Set([...knight.hand, ...knight.draw].map((c) => c.uid)).size).toBe(10)
  })

  it('takes damage from block first, and block lasts until the start of its owner’s next turn', () => {
    const combat = startCombat([ann, slime], rng)
    const knight = fighter(combat, 'seat:s1')
    playCard(combat, 'seat:s1', card(combat, 'seat:s1', 'defend'), undefined, rng)
    playCard(combat, 'seat:s1', card(combat, 'seat:s1', 'defend'), undefined, rng)
    expect(knight.block).toBe(6)
    endTurn(combat, 'seat:s1', rng)

    playCard(combat, 'enemy:e1', card(combat, 'enemy:e1', 'attack'), 'seat:s1', rng)
    expect([knight.block, knight.hp]).toEqual([3, 30])
    endTurn(combat, 'enemy:e1', rng)
    expect(knight.block).toBe(0)
    endTurn(combat, 'seat:s1', rng)
    playCard(combat, 'enemy:e1', card(combat, 'enemy:e1', 'attack'), 'seat:s1', rng)
    expect(knight.hp).toBe(27)
  })

  it('needs mana and a living opponent to play a card, and ends the fight when one side has nobody standing', () => {
    const combat = startCombat([ann, slime, maw], rng)
    const attack = card(combat, 'seat:s1', 'attack')
    expect(playCard(combat, 'seat:s1', attack, 'seat:s1', rng)).toBe('Choose an opponent to target.')
    fighter(combat, 'enemy:e2').hp = 0
    expect(playCard(combat, 'seat:s1', attack, 'enemy:e2', rng)).toBe('Choose an opponent to target.')
    for (let i = 0; i < 3; i++) playCard(combat, 'seat:s1', card(combat, 'seat:s1', 'defend'), undefined, rng)
    expect(playCard(combat, 'seat:s1', attack, 'enemy:e1', rng)).toBe('Not enough mana.')

    endTurn(combat, 'seat:s1', rng)
    endTurn(combat, 'enemy:e1', rng)
    fighter(combat, 'enemy:e1').hp = 3
    expect(playCard(combat, 'seat:s1', card(combat, 'seat:s1', 'attack'), 'enemy:e1', rng)).toBeNull()
    expect(combat.winner).toBe('party')
    expect(endTurn(combat, 'seat:s1', rng)).toBe('The fight is over.')
  })
})
