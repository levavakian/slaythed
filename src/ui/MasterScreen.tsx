import { useState, useSyncExternalStore } from 'react'
import { ENEMIES, fighterDef } from '../game/content'
import { initiativeOrder, MASTER, viewFor, type Action, type Room } from '../game/room'
import type { Host, HostStatus } from '../net/host'
import type { SaveMeta } from '../storage'
import { Logo } from './art'
import { Battle } from './Battle'
import { Avatar, classes, Notice, Pill, SoundToggle, type Tone } from './common'

const STATUS: Record<HostStatus, [string, Tone]> = {
  connecting: ['Connecting…', 'warn'],
  online: ['Online', 'ok'],
  offline: ['Offline, reconnecting…', 'bad'],
  replaced: ['Open in another tab', 'bad'],
}

export function MasterScreen({ host, save, onLeave }: { host: Host; save: SaveMeta; onLeave(): void }) {
  const { room, status, error } = useSyncExternalStore(host.subscribe, host.getSnapshot)
  const [problem, setProblem] = useState<string | null>(null)
  const act = (action: Action) => setProblem(host.act(action))

  if (status === 'replaced') {
    return <Notice title="Open in another tab" text="This room was opened again in another tab or window, which runs it now." action="Back to the start" onAction={onLeave} />
  }
  const view = viewFor(room, MASTER)
  const [label, tone] = STATUS[status]
  return (
    <div className="screen">
      <header className="topbar panel">
        <div className="brand">
          <Logo />
          <span>{save.name}</span>
        </div>
        <Invite code={room.code} />
        <Pill tone={tone}>{label}</Pill>
        {view.combat && (
          <button
            className="ghost small danger"
            onClick={() => {
              if (confirm('End this fight for everyone?')) act({ type: 'endCombat' })
            }}
          >
            End fight
          </button>
        )}
        <SoundToggle />
        <button className="ghost small" onClick={onLeave}>
          Leave
        </button>
      </header>
      {status === 'offline' && (
        <p className="banner bad">
          Lost the connection{error ? ` (${error})` : ''}. Reconnecting… What you do meanwhile is kept, and reaches the players when it is back.
        </p>
      )}
      {problem && (
        <p className="banner warn" role="alert">
          {problem}
        </p>
      )}
      {view.combat ? <Battle combat={view.combat} seats={view.seats} viewer={MASTER} act={async (action) => host.act(action)} /> : <Lobby room={room} act={act} />}
    </div>
  )
}

function Invite({ code }: { code: string }) {
  const [copied, setCopied] = useState(false)
  const link = `${location.origin}${location.pathname}?room=${code}`
  async function copy() {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      prompt('Send the players this link:', link)
    }
  }
  return (
    <div className="invite">
      <span className="muted">Room</span>
      <strong className="code">{code}</strong>
      <button className="small" onClick={() => void copy()}>
        {copied ? 'Copied!' : 'Copy invite link'}
      </button>
    </div>
  )
}

function Lobby({ room, act }: { room: Room; act(action: Action): void }) {
  const order = initiativeOrder(room)
  const party = order.some((key) => key.startsWith('seat:'))
  const enemies = room.setup.enemies.length > 0
  return (
    <div className="lobby">
      <section className="panel">
        <h2>Players</h2>
        {room.seats.length === 0 ? (
          <p className="muted">Nobody has joined yet. Send the players the invite link, or the room code.</p>
        ) : (
          <ul className="list">
            {room.seats.map((seat) => (
              <li key={seat.id} className="row">
                <span className={classes('dot', seat.online && 'on')} title={seat.online ? 'Here' : 'Away'} />
                {seat.characterId ? <Avatar defId={seat.characterId} /> : <span className="avatar empty" />}
                <span className="grow">
                  <strong>{seat.name}</strong>
                  <span>
                    {seat.characterId ? fighterDef(seat.characterId).name : 'Choosing a character…'}
                    {!seat.online && ' · away'}
                  </span>
                </span>
                {!seat.online && (
                  <button className="ghost small" onClick={() => act({ type: 'removeSeat', seatId: seat.id })}>
                    Remove
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel">
        <h2>
          Encounter <span className="secret">Hidden from players</span>
        </h2>
        <div className="roster">
          {ENEMIES.map((def) => (
            <button key={def.id} onClick={() => act({ type: 'addEnemy', defId: def.id })} aria-label={`Add ${def.name}`}>
              <Avatar defId={def.id} />
              <strong>{def.name}</strong>
              <small>
                {def.maxHp} HP · {def.mana} mana
              </small>
              <small className="add">+ Add</small>
            </button>
          ))}
        </div>
        {enemies ? (
          <ul className="list">
            {room.setup.enemies.map((enemy) => (
              <li key={enemy.key} className="row">
                <Avatar defId={enemy.defId} />
                <span className="grow">
                  <strong>{enemy.name}</strong>
                </span>
                <button className="ghost small" onClick={() => act({ type: 'removeEnemy', key: enemy.key })}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Add the enemies for the next fight.</p>
        )}
      </section>

      <section className="panel">
        <h2>Initiative</h2>
        <p className="muted">Enter everyone's initiative roll: the highest goes first. The arrows break ties.</p>
        {order.length > 0 && (
          <ol className="list order">
            {order.map((key, i) => (
              <InitiativeRow key={key} room={room} entry={key} position={i} last={i === order.length - 1} act={act} />
            ))}
          </ol>
        )}
        <button className="primary start" disabled={!party || !enemies} onClick={() => act({ type: 'startCombat' })}>
          Start the fight
        </button>
        {!party && <p className="muted">Waiting for a player to choose a character.</p>}
        {party && !enemies && <p className="muted">Add at least one enemy.</p>}
      </section>
    </div>
  )
}

function InitiativeRow(props: { room: Room; entry: string; position: number; last: boolean; act(action: Action): void }) {
  const { room, entry, position, last, act } = props
  const [kind, id] = entry.split(':')
  const seat = kind === 'seat' ? room.seats.find((s) => s.id === id) : undefined
  const enemy = kind === 'enemy' ? room.setup.enemies.find((e) => e.key === id) : undefined
  const name = seat?.name ?? enemy?.name ?? '?'
  const roll = room.setup.rolls[entry]

  function commit(text: string) {
    const value = text.trim() === '' ? null : Number(text)
    if (value !== (roll ?? null) && (value === null || Number.isFinite(value))) act({ type: 'setRoll', key: entry, roll: value })
  }

  return (
    <li className="row">
      <span className="pos">{position + 1}</span>
      <Avatar defId={seat?.characterId ?? enemy!.defId} />
      <span className="grow">
        <strong>{name}</strong>
        <span className={classes('tag', seat ? 'party' : 'enemies')}>{seat ? 'Player' : 'Enemy'}</span>
      </span>
      <input
        key={roll ?? ''}
        type="number"
        inputMode="numeric"
        placeholder="–"
        aria-label={`Initiative roll for ${name}`}
        defaultValue={roll ?? ''}
        onBlur={(event) => commit(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur()
        }}
      />
      <button className="ghost small" aria-label={`Move ${name} up`} disabled={position === 0} onClick={() => act({ type: 'move', key: entry, by: -1 })}>
        ▲
      </button>
      <button className="ghost small" aria-label={`Move ${name} down`} disabled={last} onClick={() => act({ type: 'move', key: entry, by: 1 })}>
        ▼
      </button>
    </li>
  )
}
