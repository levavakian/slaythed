// The master's sessions, kept in this browser's localStorage: the durable data of the game
// (human/design.md). Each session is a room, under a name, with its own room code.

import { CHARACTERS, ENEMIES } from './game/library'
import { newAgentKey, newRoom, type Room } from './game/room'
import { newCode, newId } from './net/protocol'

export interface SaveMeta {
  id: string
  name: string
  code: string
  updatedAt: number
}

const INDEX = 'slaythed.saves'
const saveKey = (id: string) => `slaythed.save.${id}`
/** The shape of what is saved. A save of the shape before is brought up to date; one of another is not loaded. */
const FORMAT = 2

/** The sessions, the one played last first. */
export function listSaves(): SaveMeta[] {
  return (read<SaveMeta[]>(INDEX) ?? []).sort((a, b) => b.updatedAt - a.updatedAt)
}

export function createSave(name: string): SaveMeta {
  const room = newRoom(newCode())
  const meta: SaveMeta = { id: newId(), name: name.trim() || 'Untitled session', code: room.code, updatedAt: Date.now() }
  localStorage.setItem(INDEX, JSON.stringify([...listSaves(), meta]))
  writeSave(meta.id, room)
  return meta
}

export function loadSave(id: string): Room | null {
  const save = read<{ format: number; room: Room }>(saveKey(id))
  if (save?.format === 1) return upgrade(save.room)
  return save?.format === FORMAT ? save.room : null
}

/**
 * A save from before the characters and enemies of human/design.md section 2, whose placeholders
 * are gone: it keeps its room code and players, who choose characters again, and its fight ends.
 */
function upgrade(room: Room): Room {
  const known = (defs: { id: string }[], id: string | null) => defs.some((def) => def.id === id)
  return {
    ...room,
    phase: 'lobby',
    combat: null,
    packs: [],
    agentKey: newAgentKey(),
    seats: room.seats.map((seat) => ({ ...seat, characterId: known(CHARACTERS, seat.characterId) ? seat.characterId : null })),
    setup: { ...room.setup, enemies: room.setup.enemies.filter((enemy) => known(ENEMIES, enemy.defId)) },
  }
}

export function writeSave(id: string, room: Room) {
  localStorage.setItem(saveKey(id), JSON.stringify({ format: FORMAT, room }))
  localStorage.setItem(INDEX, JSON.stringify(listSaves().map((meta) => (meta.id === id ? { ...meta, updatedAt: Date.now() } : meta))))
}

export function deleteSave(id: string) {
  localStorage.removeItem(saveKey(id))
  localStorage.setItem(INDEX, JSON.stringify(listSaves().filter((meta) => meta.id !== id)))
}

function read<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null
  } catch {
    return null
  }
}
