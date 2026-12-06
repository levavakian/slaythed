import { describe, expect, it } from 'vitest'
import { tryOut } from '../src/game/check'
import { endTurn, playCard, startCombat, type Combat, type Entrant } from '../src/game/combat'
import { libraryFor } from '../src/game/library'
import { Game } from '../src/game/rules'

const lib = libraryFor([])
/** Every die rolls its middle face, and every deck is shuffled the same way. */
const middle = () => 0.5
/** Rolls these faces, as [face, sides], in order, then the middle of every die. */
function rolls(...faces: [number, number][]) {
  const queue = faces.map(([face, sides]) => (face - 0.5) / sides)
  return () => queue.shift() ?? 0.5
}

const fighter = (id: string, defId: string, name: string): Entrant =>
  id.startsWith('seat:') ? { id, side: 'party', defId, name, seat: id.slice(5) } : { id, side: 'enemies', defId, name, seat: null }
const SAUREN = fighter('seat:s', 'sauren', 'Sauren')
const KELVIN = fighter('seat:k', 'kelvin', 'Kelvin')
const LEVITICA = fighter('seat:l', 'levitica', 'Levitica')
const BODYMOD = fighter('enemy:b', 'bodymod-1', 'Bodymod')
const SEEBER = fighter('enemy:s', 'seeber-1', 'Seeber')
const SEWER = fighter('enemy:c', 'sewer-christian-1', 'Sewer Christian')
const VC = fighter('enemy:v', 'vc-1', 'VC')

const fight = (...entrants: Entrant[]) => startCombat(entrants, lib, middle)
const who = (combat: Combat, id: string) => combat.fighters.find((f) => f.id === id)!
const active = (combat: Combat) => combat.order[combat.turn]
/** Gives a fighter these cards in place of its hand: their uids. */
function hand(combat: Combat, id: string, ...cardIds: string[]): string[] {
  const g = new Game(combat, lib, middle)
  who(combat, id).hand = cardIds.map((cardId) => g.makeCard(cardId))
  return who(combat, id).hand.map((card) => card.uid)
}
/** The active fighter plays a card, rolling as rng says. */
const play = (combat: Combat, uid: string, targetId?: string, answer?: unknown, rng = middle) =>
  playCard(new Game(combat, lib, rng), active(combat), uid, targetId, answer)
const end = (combat: Combat) => endTurn(new Game(combat, lib, middle), active(combat))

describe('combat', () => {
  it('gives turns one at a time in initiative order, skipping whoever is down, and every fighter holds a hand between turns', () => {
    const combat = fight(LEVITICA, BODYMOD, KELVIN)
    expect(active(combat)).toBe('seat:l')
    expect(combat.fighters.map((f) => f.hand.length)).toEqual([5, 5, 5])
    expect(endTurn(new Game(combat, lib, middle), 'enemy:b')).toBe("It is Levitica's turn.")

    expect(end(combat)).toBeNull()
    expect(active(combat)).toBe('enemy:b')
    who(combat, 'seat:k').hp = 0
    expect(end(combat)).toBeNull()
    expect([active(combat), combat.round]).toEqual(['seat:l', 2])
  })

  it('passes the turn on from whoever goes down on it, whose attack stops there', () => {
    const combat = fight(BODYMOD, KELVIN, SEWER)
    who(combat, 'seat:k').statuses.push({ id: 'trojan-payload', stacks: 1 })
    who(combat, 'enemy:b').hp = 3
    // The first punch takes 2 of Kelvin's HP, and Trojan's 1d10 (6) answers it.
    expect(play(combat, hand(combat, 'enemy:b', 'punch-sequence')[0], 'seat:k')).toBeNull()
    expect([who(combat, 'enemy:b').hp, who(combat, 'seat:k').hp, active(combat)]).toEqual([0, 18, 'seat:k'])
  })

  it('rolls to hit with a d20 plus the attack modifier against AP, and a natural 20 always hits for double damage', () => {
    const combat = fight(LEVITICA, BODYMOD)
    const [a, b, c] = hand(combat, 'seat:l', 'shoot', 'shoot', 'shoot')
    const bodymod = who(combat, 'enemy:b')
    who(combat, 'seat:l').attack = 3
    // 6 + 3 is short of AP 10; 7 + 3 reaches it.
    expect(play(combat, a, 'enemy:b', undefined, rolls([6, 20]))).toBeNull()
    expect(bodymod.hp).toBe(10)
    play(combat, b, 'enemy:b', undefined, rolls([7, 20], [3, 6]))
    expect(bodymod.hp).toBe(7)
    bodymod.ap = 40
    play(combat, c, 'enemy:b', undefined, rolls([20, 20], [3, 6]))
    expect(bodymod.hp).toBe(1)
  })

  it('sends consumable cards to the graveyard when played, and ephemeral ones also when their turn ends unplayed', () => {
    const combat = fight(LEVITICA, BODYMOD)
    const [load, pray] = hand(combat, 'seat:l', 'load-fire', 'pray', 'tweet', 'craft')
    play(combat, load)
    play(combat, pray)
    end(combat)
    const levitica = who(combat, 'seat:l')
    expect(levitica.graveyard.map((card) => card.cardId)).toEqual(['load-fire', 'tweet', 'craft'])
    expect(levitica.discard.map((card) => card.cardId)).toEqual(['pray'])
    expect(levitica.res.prayers).toBe(1)
  })

  it('halves damage to whoever Packet Redirect covers, gives its player the rest, and lets Trojan answer that damage but not damage dealt back', () => {
    const combat = fight(KELVIN, LEVITICA, BODYMOD)
    const [redirect, trojan] = hand(combat, 'seat:k', 'packet-redirect', 'trojan')
    expect(play(combat, redirect, 'seat:l')).toBeNull()
    expect(play(combat, trojan, undefined, 'payload')).toBeNull()
    end(combat)
    end(combat)
    const [punch] = hand(combat, 'enemy:b', 'punch-sequence')
    new Game(combat, lib, middle).addStatus(who(combat, 'enemy:b'), 'trojan-payload')
    // Three punches of 3: Levitica takes 1 of each and Kelvin 2, and his Trojan hits back for 1 each time.
    play(combat, punch, 'seat:l', undefined, rolls([3, 3], [1, 10], [3, 3], [1, 10], [3, 3], [1, 10]))
    expect([who(combat, 'seat:l').hp, who(combat, 'seat:k').hp, who(combat, 'enemy:b').hp]).toEqual([12, 14, 7])
  })

  it('splits the damage a Hedging fighter takes evenly with the allies beside it, rounded down', () => {
    const combat = fight(LEVITICA, BODYMOD, VC, SEWER)
    end(combat)
    end(combat)
    play(combat, hand(combat, 'enemy:v', 'hedge')[0])
    end(combat)
    end(combat)
    play(combat, hand(combat, 'seat:l', 'shoot')[0], 'enemy:v', undefined, rolls([15, 20], [5, 6]))
    expect(['enemy:b', 'enemy:v', 'enemy:c'].map((id) => who(combat, id).hp)).toEqual([9, 9, 9])
  })

  it('holds no more Threads than cores, and puts them on whoever intercepts them', () => {
    const combat = fight(KELVIN, SEEBER, SEWER)
    const g = new Game(combat, lib, middle)
    expect(g.addThreads(who(combat, 'seat:k'), who(combat, 'enemy:c'), 5)).toBe(3)
    expect(g.stacks(who(combat, 'enemy:c'), 'thread')).toBe(3)
    g.removeStatus(who(combat, 'enemy:c'), 'thread')

    end(combat)
    expect(play(combat, hand(combat, 'enemy:s', 'intercept-query')[0], 'enemy:c')).toBeNull()
    end(combat)
    end(combat)
    expect(who(combat, 'seat:k').res.threads).toBe(3)
    expect(play(combat, hand(combat, 'seat:k', 'query')[0], 'enemy:c')).toBeNull()
    expect([g.stacks(who(combat, 'enemy:s'), 'thread'), g.stacks(who(combat, 'enemy:c'), 'thread'), who(combat, 'seat:k').res.threads]).toEqual([1, 0, 2])
  })

  it('lets System Collapse spend the target’s Threads on its dice, and doubles all damage to a target whose Threads fill its cores', () => {
    const combat = fight(KELVIN, VC)
    new Game(combat, lib, middle).addThreads(who(combat, 'seat:k'), who(combat, 'enemy:v'), 3)
    const [collapse] = hand(combat, 'seat:k', 'system-collapse')
    expect(play(combat, collapse, 'enemy:v', { dice: 2, sides: 2, power: 3 })).toMatch(/choose first/)
    // (2d2)^2, rolled 2 and 1: 9, doubled.
    expect(play(combat, collapse, 'enemy:v', { dice: 2, sides: 2, power: 2 }, rolls([2, 2], [1, 2]))).toBeNull()
    expect(who(combat, 'enemy:v').hp).toBe(0)
    expect(combat.winner).toBe('party')
  })

  it('gives Sauren a Honeypot of a card from an enemy whose Discourse is above half its HP, played on her side, and the enemy then has no mana', () => {
    const baited = (play: boolean) => {
      const combat = fight(BODYMOD, SAUREN)
      new Game(combat, lib, middle).addStatus(who(combat, 'enemy:b'), 'discourse', { stacks: 6 })
      end(combat)
      const honeypot = who(combat, 'seat:s').hand.find((card) => card.cardId === 'honeypot')!
      expect(honeypot.data).toMatchObject({ enemy: 'enemy:b', psyop: false })
      honeypot.data!.copy = 'punch-sequence'
      if (play) {
        expect(playCard(new Game(combat, lib, middle), 'seat:s', honeypot.uid, 'enemy:b', undefined)).toMatch(/Choose yourself or an ally/)
        expect(playCard(new Game(combat, lib, middle), 'seat:s', honeypot.uid, 'seat:s/anonymouse', undefined)).toBeNull()
      }
      end(combat)
      return combat
    }
    const played = baited(true)
    expect(who(played, 'seat:s/anonymouse').hp).toBe(4)
    expect(who(played, 'enemy:b').mana).toBe(0)
    // Left in hand, it plays itself as the turn ends.
    const left = baited(false)
    expect(left.log.some((entry) => entry.text.includes('Honeypot plays itself'))).toBe(true)
    expect(who(left, 'enemy:b').mana).toBe(0)
  })

  it('fires the loaded canister: Fire at a target and the enemies beside it, Grapple at its next turn’s mana', () => {
    const combat = fight(LEVITICA, BODYMOD, VC, SEWER)
    who(combat, 'seat:l').mana = 9
    const [fire, launch, grapple, again, more] = hand(combat, 'seat:l', 'load-fire', 'fire-launcher', 'load-grapple', 'fire-launcher', 'fire-launcher')
    play(combat, fire)
    play(combat, launch, 'enemy:v', undefined, rolls([1, 4], [2, 4], [3, 4]))
    expect(['enemy:v', 'enemy:b', 'enemy:c'].map((id) => who(combat, id).hp)).toEqual([9, 8, 7])
    play(combat, grapple)
    play(combat, again, 'enemy:b', undefined, rolls([3, 3]))
    expect(play(combat, more, 'enemy:b')).toBe('Nothing is loaded.')
    end(combat)
    expect([active(combat), who(combat, 'enemy:b').mana]).toEqual(['enemy:b', 1])
  })

  it('gets someone who is down back up, and ends the fight when only a companion stands', () => {
    const combat = fight(LEVITICA, SAUREN, BODYMOD)
    who(combat, 'seat:s').hp = 0
    who(combat, 'seat:l').res.prayers = 2
    expect(play(combat, hand(combat, 'seat:l', 'get-up')[0], 'seat:s', undefined, rolls([3, 5]))).toBeNull()
    expect(who(combat, 'seat:s').hp).toBe(3)

    who(combat, 'seat:l').hp = 0
    who(combat, 'seat:s').hp = 0
    end(combat)
    expect(combat.winner).toBe('enemies')
  })

  it('plays every card and status there is without failing', () => {
    expect(tryOut(lib, [...lib.cards.keys(), ...lib.statuses.keys()])).toEqual([])
  })
})
