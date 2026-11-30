import { useState } from 'react'
import { randomRng } from './game/dice'
import { BROKER } from './net/config'
import { Host } from './net/host'
import { PlayerLink } from './net/player'
import { listSaves, loadSave, writeSave, type SaveMeta } from './storage'
import { Home } from './ui/Home'
import { MasterScreen } from './ui/MasterScreen'
import { PlayerScreen } from './ui/PlayerScreen'

/** What this tab is doing, kept for this tab alone (sessionStorage), so that a reload goes back to it. */
type Session = { kind: 'master'; saveId: string } | { kind: 'player'; code: string; name: string }

export type Screen = { kind: 'home' } | { kind: 'master'; host: Host; save: SaveMeta } | { kind: 'player'; player: PlayerLink }

const SESSION = 'slaythed.session'

function open(session: Session | null): Screen {
  if (session?.kind === 'master') {
    const save = listSaves().find((s) => s.id === session.saveId)
    const room = save && loadSave(save.id)
    if (save && room) {
      sessionStorage.setItem(SESSION, JSON.stringify(session))
      history.replaceState(null, '', `?room=${room.code}`)
      return { kind: 'master', save, host: new Host(BROKER, room, randomRng, (changed) => writeSave(save.id, changed)) }
    }
  } else if (session?.kind === 'player') {
    sessionStorage.setItem(SESSION, JSON.stringify(session))
    history.replaceState(null, '', `?room=${session.code}`)
    return { kind: 'player', player: new PlayerLink(BROKER, session.code, session.name) }
  }
  sessionStorage.removeItem(SESSION)
  return { kind: 'home' }
}

/** The screen this tab was on before it was reloaded, or the start. */
export function resume(): Screen {
  try {
    return open(JSON.parse(sessionStorage.getItem(SESSION) ?? 'null') as Session | null)
  } catch {
    return open(null)
  }
}

export function App({ initial }: { initial: Screen }) {
  const [screen, setScreen] = useState(initial)

  function go(session: Session | null) {
    if (screen.kind === 'master') screen.host.close()
    if (screen.kind === 'player') screen.player.leave()
    setScreen(open(session))
  }

  if (screen.kind === 'master') return <MasterScreen host={screen.host} save={screen.save} onLeave={() => go(null)} />
  if (screen.kind === 'player') return <PlayerScreen player={screen.player} onLeave={() => go(null)} />
  return <Home onHost={(saveId) => go({ kind: 'master', saveId })} onJoin={(code, name) => go({ kind: 'player', code, name })} />
}
