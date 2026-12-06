import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { ENEMIES, fighterDef, libraryFor } from '../game/library'
import { initiativeOrder, MASTER, viewFor, type Action, type Pile, type Room } from '../game/room'
import type { Host, HostSnapshot, HostStatus } from '../net/host'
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
  const { room, status, error, news } = useSyncExternalStore(host.subscribe, host.getSnapshot)
  const [problem, setProblem] = useState<string | null>(null)
  const [agent, setAgent] = useState(false)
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
        <button className="ghost small" aria-pressed={agent} aria-expanded={agent} onClick={() => setAgent(!agent)}>
          Agent
        </button>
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
      <News news={news} />
      {agent && <AgentPanel room={room} act={act} />}
      {view.combat ? <Battle combat={view.combat} seats={view.seats} viewer={MASTER} act={async (action) => host.act(action)} /> : <Lobby room={room} act={act} />}
    </div>
  )
}

function Invite({ code }: { code: string }) {
  return (
    <div className="invite">
      <span className="muted">Room</span>
      <strong className="code">{code}</strong>
      <CopyButton text={`${location.origin}${location.pathname}?room=${code}`} ask="Send the players this link:">
        Copy invite link
      </CopyButton>
    </div>
  )
}

/** Copies text, or shows it to copy by hand where the clipboard is not allowed. */
function CopyButton({ text, ask, children }: { text: string; ask: string; children: ReactNode }) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      prompt(ask, text)
    }
  }
  return (
    <button className="small" onClick={() => void copy()}>
      {copied ? 'Copied!' : children}
    </button>
  )
}

/** What the master's agent did last, for a few seconds. */
function News({ news }: { news: HostSnapshot['news'] }) {
  const [shown, setShown] = useState(0)
  useEffect(() => {
    if (!news) return
    setShown(news.n)
    const timer = setTimeout(() => setShown(0), 8000)
    return () => clearTimeout(timer)
  }, [news])
  if (!news || shown !== news.n) return null
  return (
    <p className="banner news" role="status">
      {news.text}
    </p>
  )
}

/**
 * The master's agent: the room's agent key, which lets an agent add cards and statuses to the game
 * while it is played (human/design.md section 2), the cards it added, and a card to give a fighter.
 */
function AgentPanel({ room, act }: { room: Room; act(action: Action): void }) {
  const lib = libraryFor(room.packs)
  const [reveal, setReveal] = useState(false)
  const brief = `Add cards to my Slaythed game while we play: room ${room.code}, agent key ${room.agentKey}. The adding-live-cards skill in https://github.com/levavakian/slaythed says how.`
  return (
    <section className="panel agent" aria-label="Agent">
      <h2>
        Agent <span className="secret">Hidden from players</span>
      </h2>
      <p className="muted">
        An agent can add new cards and effects to this game while you play. Give it the room code and this key: anyone who has it can change the game, until you make a new
        one.
      </p>
      <div className="agent-key">
        <span className="muted">Key</span>
        <code>{reveal ? room.agentKey : '•'.repeat(room.agentKey.length)}</code>
        <button className="ghost small" onClick={() => setReveal(!reveal)}>
          {reveal ? 'Hide' : 'Show'}
        </button>
        <CopyButton text={brief} ask="Give your agent this:">
          Copy for your agent
        </CopyButton>
        <button
          className="ghost small danger"
          onClick={() => {
            if (confirm('Make a new key? The old one stops working.')) act({ type: 'newAgentKey' })
          }}
        >
          New key
        </button>
      </div>
      <h3>Cards it added</h3>
      {room.packs.length === 0 ? (
        <p className="muted">None yet.</p>
      ) : (
        <ul className="list">
          {[...room.packs].reverse().map((pack) => (
            <li key={pack.id} className="row">
              <span className="grow">
                <strong>{pack.names.join(', ')}</strong>
                <span>
                  {new Date(pack.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} · {pack.id}
                </span>
              </span>
              <button className="ghost small" onClick={() => act({ type: 'removePack', packId: pack.id })}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      {lib.errors.map((text) => (
        <p key={text} className="banner bad">
          No longer works: {text}
        </p>
      ))}
      {room.combat && <GiveCard room={room} act={act} />}
    </section>
  )
}

/** Puts copies of any card, an agent's too, in a fighter's hand or piles. */
function GiveCard({ room, act }: { room: Room; act(action: Action): void }) {
  const lib = libraryFor(room.packs)
  const fighters = room.combat!.fighters
  // The agent's cards first, newest first, then the rest by name.
  const cards = [...lib.cards.values()].sort((a, b) => Number(lib.custom.has(b.id)) - Number(lib.custom.has(a.id)) || a.name.localeCompare(b.name))
  const [cardId, setCardId] = useState(cards[0].id)
  const [fighter, setFighter] = useState(fighters[0].id)
  const [to, setTo] = useState<Pile>('hand')
  const [count, setCount] = useState(1)
  return (
    <>
      <h3>Give a card</h3>
      <div className="give">
        <label>
          Card
          <select value={cardId} onChange={(event) => setCardId(event.target.value)}>
            {cards.map((card) => (
              <option key={card.id} value={card.id}>
                {card.name}
                {lib.custom.has(card.id) ? ' (new)' : ''}
              </option>
            ))}
          </select>
        </label>
        <label>
          To
          <select value={fighter} onChange={(event) => setFighter(event.target.value)}>
            {fighters.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Into
          <select value={to} onChange={(event) => setTo(event.target.value as Pile)}>
            <option value="hand">Hand</option>
            <option value="draw">Draw pile</option>
            <option value="discard">Discard pile</option>
          </select>
        </label>
        <label>
          Copies
          <input type="number" min={1} max={10} value={count} onChange={(event) => setCount(Math.round(Number(event.target.value)))} />
        </label>
        <button onClick={() => act({ type: 'giveCard', cardId, fighter, to, count })}>Give</button>
      </div>
    </>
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
                Level {def.level ?? 1} · {def.maxHp} HP · AP {def.ap}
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
