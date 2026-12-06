import { useState, useSyncExternalStore } from 'react'
import { CHARACTERS, fighterDef } from '../game/library'
import type { Action, RoomView } from '../game/room'
import type { PlayerLink, PlayerStatus } from '../net/player'
import { Logo } from './art'
import { Battle } from './Battle'
import { Deck } from './Card'
import { Avatar, classes, Notice, Pill, SoundToggle, type Tone } from './common'

const STATUS: Record<PlayerStatus, [string, Tone]> = {
  waiting: ['Waiting for the master', 'warn'],
  joined: ['Connected', 'ok'],
  away: ['Master away', 'warn'],
  closed: ['Room closed', 'bad'],
  refused: ['Not in the room', 'bad'],
}

export function PlayerScreen({ player, onLeave }: { player: PlayerLink; onLeave(): void }) {
  const { status, online, view, why } = useSyncExternalStore(player.subscribe, player.getSnapshot)
  const [problem, setProblem] = useState<string | null>(null)

  if (status === 'refused') return <Notice title="You are not in the room" text={why ?? ''} action="Back to the start" onAction={onLeave} />

  const act = async (action: Action) => setProblem(await player.act(action))
  const [label, tone]: [string, Tone] = online ? STATUS[status] : ['Reconnecting…', 'bad']
  const watching = view?.combat && !view.combat.fighters.some((fighter) => fighter.seat === view.you)
  return (
    <div className="screen">
      <header className="topbar panel">
        <div className="brand">
          <Logo />
          <span>Room {player.code}</span>
        </div>
        <span className="muted">
          Playing as <strong>{player.name}</strong>
        </span>
        <Pill tone={tone}>{label}</Pill>
        <SoundToggle />
        <button className="ghost small" onClick={onLeave}>
          Leave
        </button>
      </header>
      {status === 'away' && <p className="banner warn">The master's connection dropped. The game goes on when they are back.</p>}
      {status === 'closed' && <p className="banner warn">The master closed the room. You will be back in as soon as they open it again.</p>}
      {watching && <p className="banner warn">You are watching this fight. Choose a character before the next one to join it.</p>}
      {problem && (
        <p className="banner warn" role="alert">
          {problem}
        </p>
      )}
      {!view ? (
        <section className="panel joining">
          <h2>Joining room {player.code}…</h2>
          <p className="muted">{online ? 'Waiting for the master to open the room.' : 'Connecting…'}</p>
        </section>
      ) : view.combat ? (
        <Battle combat={view.combat} seats={view.seats} viewer={{ kind: 'seat', id: view.you! }} act={(action) => player.act(action)} />
      ) : (
        <Lobby view={view} joined={status === 'joined'} act={(action) => void act(action)} />
      )}
    </div>
  )
}

function Lobby({ view, joined, act }: { view: RoomView; joined: boolean; act(action: Action): void }) {
  const me = view.seats.find((seat) => seat.id === view.you)
  return (
    <div className="lobby">
      <section className="panel wide">
        <h2>Choose your character</h2>
        <div className="characters">
          {CHARACTERS.map((def) => {
            const chosen = me?.characterId === def.id
            const others = view.seats.filter((seat) => seat.characterId === def.id && seat.id !== view.you)
            return (
              <div key={def.id} className={classes('character', chosen && 'chosen')}>
                <span className="faces">
                  <Avatar defId={def.id} />
                  {def.companions?.map((id) => (
                    <span key={id} className="companion-face" title={`With ${fighterDef(id).name}`}>
                      <Avatar defId={id} />
                    </span>
                  ))}
                </span>
                <strong>{def.name}</strong>
                <span className="muted">
                  {def.maxHp} HP · AP {def.ap} · {def.mana} mana a turn
                </span>
                {def.blurb && <p className="blurb">{def.blurb}</p>}
                <details className="deck-list">
                  <summary>Deck: {def.deck.length} cards</summary>
                  <Deck cards={def.deck} />
                </details>
                <button className={chosen ? 'small' : 'primary small'} onClick={() => act({ type: 'pickCharacter', characterId: def.id })} aria-pressed={chosen}>
                  {chosen ? 'Chosen' : 'Choose'}
                </button>
                {others.length > 0 && <small className="muted">Also chosen by {others.map((seat) => seat.name).join(', ')}</small>}
              </div>
            )
          })}
        </div>
      </section>
      <section className="panel">
        <h2>Players</h2>
        <ul className="list">
          {view.seats.map((seat) => (
            <li key={seat.id} className="row">
              <span className={classes('dot', seat.online && 'on')} />
              {seat.characterId ? <Avatar defId={seat.characterId} /> : <span className="avatar empty" />}
              <span className="grow">
                <strong>
                  {seat.name}
                  {seat.id === view.you && ' (you)'}
                </strong>
                <span>{seat.characterId ? fighterDef(seat.characterId).name : 'Choosing a character…'}</span>
              </span>
            </li>
          ))}
        </ul>
        {!me?.characterId ? (
          <p className="muted">Choose a character to join the next fight.</p>
        ) : (
          joined && <p className="muted">The master is preparing the fight.</p>
        )}
      </section>
    </div>
  )
}
