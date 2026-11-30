// The master's game and the players' games, talking through a real MQTT broker on this machine.

import mqtt from 'mqtt'
import { afterAll, beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest'
import { startBroker } from '../scripts/broker.ts'
import { MASTER, newRoom, viewFor, type Room } from '../src/game/room'
import { Host } from '../src/net/host'
import type { BrokerConfig } from '../src/net/link'
import { PlayerLink } from '../src/net/player'
import { topics, type MasterMessage, type PlayerMessage } from '../src/net/protocol'

/** Every d4 rolls a 3. */
const rng = () => 0.5
let broker: Awaited<ReturnType<typeof startBroker>>
let config: BrokerConfig

beforeAll(async () => {
  broker = await startBroker()
  config = { url: broker.url }
})
afterAll(() => broker.close())

function host(room: Room, onRoom: (room: Room) => void = () => {}) {
  const made = new Host(config, room, rng, onRoom)
  onTestFinished(() => made.close())
  return made
}

function player(code: string, name: string) {
  const made = new PlayerLink(config, code, name)
  onTestFinished(() => made.leave())
  return made
}

describe('multiplayer', () => {
  it('plays a fight between the master and two players, each seeing only what is theirs', async () => {
    let saved = newRoom('FIGHT')
    const master = host(saved, (room) => (saved = room))
    const ann = player('FIGHT', 'Ann')
    const bob = player('FIGHT', 'Bob')
    await vi.waitFor(() => expect(master.getSnapshot().room.seats).toHaveLength(2))
    expect(await ann.act({ type: 'pickCharacter', characterId: 'char-a' })).toBeNull()
    expect(await bob.act({ type: 'pickCharacter', characterId: 'char-b' })).toBeNull()
    const seat = (name: string) => `seat:${master.getSnapshot().room.seats.find((s) => s.name === name)!.id}`

    // The master's encounter, with the enemy going between the two players.
    expect(master.act({ type: 'addEnemy', defId: 'enemy-c' })).toBeNull()
    const enemy = `enemy:${master.getSnapshot().room.setup.enemies[0].key}`
    master.act({ type: 'setRoll', key: seat('Ann'), roll: 15 })
    master.act({ type: 'setRoll', key: enemy, roll: 10 })
    master.act({ type: 'setRoll', key: seat('Bob'), roll: 5 })
    await vi.waitFor(() => expect(bob.getSnapshot().view?.rev).toBe(master.getSnapshot().room.rev))
    expect(JSON.stringify(bob.getSnapshot().view)).not.toContain('enemy-c')

    expect(master.act({ type: 'startCombat' })).toBeNull()
    await vi.waitFor(() => expect(bob.getSnapshot().view?.combat?.order).toEqual([seat('Ann'), enemy, seat('Bob')]))

    // Ann attacks: everyone sees the enemy hurt, and only Ann sees her hand.
    const fighterIn = (link: PlayerLink, id: string) => link.getSnapshot().view!.combat!.fighters.find((f) => f.id === id)!
    const attack = fighterIn(ann, seat('Ann')).hand!.find((c) => c.cardId === 'attack')!
    expect(await ann.act({ type: 'playCard', fighterId: seat('Ann'), cardUid: attack.uid, targetId: enemy })).toBeNull()
    await vi.waitFor(() => expect(fighterIn(bob, enemy).hp).toBe(27))
    expect(fighterIn(bob, seat('Ann'))).toMatchObject({ hand: null, handCount: 4 })
    expect(fighterIn(ann, seat('Ann')).hand).toHaveLength(4)

    // Bob cannot act for Ann, and the master plays the enemy's turn.
    expect(await bob.act({ type: 'endTurn', fighterId: seat('Ann') })).toBe('Ann is not yours to play.')
    expect(await ann.act({ type: 'endTurn', fighterId: seat('Ann') })).toBeNull()
    const enemyHand = viewFor(master.getSnapshot().room, MASTER).combat!.fighters.find((f) => f.id === enemy)!.hand!
    const bite = enemyHand.find((c) => c.cardId === 'attack')!
    expect(master.act({ type: 'playCard', fighterId: enemy, cardUid: bite.uid, targetId: seat('Bob') })).toBeNull()
    await vi.waitFor(() => expect(fighterIn(bob, seat('Bob')).hp).toBe(27))

    // The master's game saved every change.
    expect(saved).toBe(master.getSnapshot().room)
  })

  it('applies an action that arrives twice only once', async () => {
    const master = host(newRoom('TWICE'))
    const room = topics('TWICE')
    const tab = await mqtt.connectAsync(broker.url)
    onTestFinished(() => void tab.endAsync())
    const acks: MasterMessage[] = []
    tab.on('message', (_topic, payload) => {
      const message = JSON.parse(payload.toString()) as MasterMessage
      if (message.type === 'ack') acks.push(message)
    })
    await tab.subscribeAsync(room.to('tab'))
    const say = (message: PlayerMessage) => tab.publishAsync(room.from('tab'), JSON.stringify(message), { qos: 1 })

    await say({ type: 'hello', name: 'Ann', inc: 0, rev: 0 })
    await say({ type: 'act', id: 'pick', action: { type: 'pickCharacter', characterId: 'char-a' } })
    await vi.waitFor(() => expect(acks).toEqual([{ type: 'ack', id: 'pick', error: null }]))
    master.act({ type: 'addEnemy', defId: 'enemy-a' })
    master.act({ type: 'startCombat' })
    const ann = `seat:${master.getSnapshot().room.seats[0].id}`

    // Ending Ann's turn twice would be refused the second time: by then it is the enemy's turn.
    await say({ type: 'act', id: 'end', action: { type: 'endTurn', fighterId: ann } })
    await say({ type: 'act', id: 'end', action: { type: 'endTurn', fighterId: ann } })
    await vi.waitFor(() => expect(acks).toHaveLength(3))
    expect(acks.slice(1)).toEqual([
      { type: 'ack', id: 'end', error: null },
      { type: 'ack', id: 'end', error: null },
    ])
    expect(master.getSnapshot().room.combat!.turn).toBe(1)
  })

  it('moves the players to the newest opening of the room, and the older one gives way', async () => {
    let saved = newRoom('AGAIN')
    const first = host(saved, (room) => (saved = room))
    const ann = player('AGAIN', 'Ann')
    await vi.waitFor(() => expect(ann.getSnapshot().status).toBe('joined'))
    expect(await ann.act({ type: 'pickCharacter', characterId: 'char-c' })).toBeNull()

    // The master reloads, or opens the room in another tab, from what was saved.
    const second = host(saved, (room) => (saved = room))
    await vi.waitFor(() => expect(first.getSnapshot().status).toBe('replaced'))
    await vi.waitFor(() => expect(second.getSnapshot().room.seats).toEqual([expect.objectContaining({ name: 'Ann', characterId: 'char-c', online: true })]))
    expect(await ann.act({ type: 'pickCharacter', characterId: 'char-b' })).toBeNull()
    expect(second.getSnapshot().room.seats[0].characterId).toBe('char-b')
    expect(first.act({ type: 'addEnemy', defId: 'enemy-a' })).toBe('This room is open in another tab now.')
  })

  it('gives a seat to whoever joins under its name, and turns away the tab that had it', async () => {
    host(newRoom('NAMES'))
    const phone = player('NAMES', 'Ann')
    await vi.waitFor(() => expect(phone.getSnapshot().status).toBe('joined'))
    expect(await phone.act({ type: 'pickCharacter', characterId: 'char-a' })).toBeNull()

    const laptop = player('NAMES', 'ann')
    await vi.waitFor(() => expect(phone.getSnapshot()).toMatchObject({ status: 'refused', why: expect.stringMatching(/another tab or device/) }))
    await vi.waitFor(() => expect(laptop.getSnapshot().view?.seats).toEqual([expect.objectContaining({ name: 'Ann', characterId: 'char-a', online: true })]))
  })
})
