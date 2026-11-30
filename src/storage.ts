// The master's sessions, kept in this browser's localStorage: the durable data of the game
// (human/design.md). Each session is a room, under a name, with its own room code.

import { newRoom, type Room } from './game/room'
import { newCode, newId } from './net/protocol'

export interface SaveMeta {
  id: string
  name: string
  code: string
  updatedAt: number
}

const INDEX = 'slaythed.saves'
const saveKey = (id: string) => `slaythed.save.${id}`
/** The shape of what is saved. A save of another shape is not loaded. */
const FORMAT = 1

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
  return save?.format === FORMAT ? save.room : null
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
