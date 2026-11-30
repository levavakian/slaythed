import { describe, expect, it } from 'vitest'
import { act, arrive, depart, initiativeOrder, MASTER, newRoom, type Action, type Actor, type Room } from '../src/game/room'

const rng = () => 0.5

function apply(room: Room, ...steps: [Actor, Action][]): Room {
  for (const [actor, action] of steps) {
    const result = act(room, actor, action, rng)
    if (result.error) throw new Error(`${action.type}: ${result.error}`)
    room = result.room
  }
  return room
}

function seat(room: Room, client: string, name: string): Room {
  const arrived = arrive(room, client, name)
  if ('error' in arrived) throw new Error(arrived.error)
  return arrived.room
}

/** A room with these players seated, each with a character, and these enemies set up. */
function ready(names: string[], enemies: string[]): Room {
  let room = newRoom('ROOMS')
  for (const name of names) {
    room = seat(room, `tab-${name}`, name)
    room = apply(room, [{ kind: 'seat', id: room.seats.at(-1)!.id }, { type: 'pickCharacter', characterId: 'char-a' }])
  }
  for (const defId of enemies) room = apply(room, [MASTER, { type: 'addEnemy', defId }])
  return room
}

describe('room', () => {
  it('orders the fight by the initiative the master enters, highest first, keeping the order of ties', () => {
    let room = ready(['Ann', 'Bob'], ['enemy-a', 'enemy-a'])
    const [ann, bob] = room.seats.map((s) => `seat:${s.id}`)
    const [e1, e2] = room.setup.enemies.map((e) => `enemy:${e.key}`)
    expect(room.setup.enemies.map((e) => e.name)).toEqual(['Enemy A', 'Enemy A 2'])

    room = apply(room, [MASTER, { type: 'setRoll', key: e2, roll: 18 }], [MASTER, { type: 'setRoll', key: bob, roll: 12 }], [MASTER, { type: 'setRoll', key: ann, roll: 12 }])
    // Bob had his roll first, so he stays ahead of Ann; whoever has no roll goes last.
    expect(initiativeOrder(room)).toEqual([e2, bob, ann, e1])
    // The master breaks the tie, and later rolls keep it broken.
    room = apply(room, [MASTER, { type: 'move', key: ann, by: -1 }], [MASTER, { type: 'setRoll', key: e1, roll: 3 }])
    expect(initiativeOrder(room)).toEqual([e2, ann, bob, e1])
    room = apply(room, [MASTER, { type: 'startCombat' }])
    expect(room.combat!.order).toEqual([e2, ann, bob, e1])
  })

  it('lets players act only for their own fighter, and the master for the enemies and to skip a player', () => {
    let room = apply(ready(['Ann', 'Bob'], ['enemy-b']), [MASTER, { type: 'startCombat' }])
    const [ann, bob] = room.seats.map((s): Actor => ({ kind: 'seat', id: s.id }))
    const [annId, bobId] = room.seats.map((s) => `seat:${s.id}`)
    const enemy = `enemy:${room.setup.enemies[0].key}`
    const refusal = (actor: Actor, action: Action) => act(room, actor, action, rng).error

    const annCard = room.combat!.fighters.find((f) => f.id === annId)!.hand[0].uid
    expect(refusal(bob, { type: 'endTurn', fighterId: annId })).toBe('Ann is not yours to play.')
    expect(refusal(MASTER, { type: 'playCard', fighterId: annId, cardUid: annCard, targetId: enemy })).toBe('Ann is not yours to play.')
    expect(refusal(ann, { type: 'addEnemy', defId: 'enemy-a' })).toBe('Only the master can do that.')

    room = apply(room, [MASTER, { type: 'endTurn', fighterId: annId }], [bob, { type: 'endTurn', fighterId: bobId }])
    expect(room.combat!.order[room.combat!.turn]).toBe(enemy)
    const enemyCard = room.combat!.fighters.find((f) => f.id === enemy)!.hand[0].uid
    expect(refusal(ann, { type: 'playCard', fighterId: enemy, cardUid: enemyCard, targetId: annId })).toBe('Enemy B is not yours to play.')
  })

  it('gives a returning player their seat and character under the same name, from any tab, until the room is full', () => {
    let room = depart(ready(['Ann'], []), 'tab-Ann')
    expect(room.seats[0].online).toBe(false)
    const back = arrive(room, 'another-tab', ' ann ')
    expect(back).toMatchObject({ ousted: 'tab-Ann', seat: { id: room.seats[0].id, name: 'Ann', characterId: 'char-a', online: true } })

    for (let i = 1; i < 8; i++) room = seat(room, `tab-${i}`, `Player ${i}`)
    expect(arrive(room, 'late', 'Zed')).toEqual({ error: 'This room is full.' })
    expect(arrive(room, 'late', 'ANN')).toMatchObject({ seat: { name: 'Ann', client: 'late' } })
  })
})
