// A fight, as a player or the master sees it: the field, with each fighter's HP, Block, AP,
// resources, and statuses; the hand of whoever's turn it is; and the log. Each plays the cards of
// the fighters that are theirs, when their turns come. What happens shows over whom it happens to
// (combat.ts Fx): damage, healing, Block, attack rolls, statuses, mana.

import { useEffect, useRef, useState, type RefObject } from 'react'
import { targetPhrase, type CardView, type Fx, type Side } from '../game/combat'
import { fighterDef, resourceName, type Answer, type Choice } from '../game/library'
import { mayEndTurn, mayPlay, type Action, type Actor, type CombatView, type FighterView, type SeatView } from '../game/room'
import { BlockIcon, D20Icon, ManaOrb, Portrait, ResourceIcon } from './art'
import { Avatar, classes } from './common'
import { FLIGHT_MS, Hand, middleOf, type Drag, type Flight } from './Hand'
import { playSound, type Sound } from './sound'

/** How long something that happened shows over a fighter, in ms: as .float in styles.css. */
const FLOAT_MS = 1400
/** Between one thing shown over a fighter and the next, in ms. */
const STAGGER = 280
/** At most this many shown at once, as after a reconnection. */
const MOST_FLOATS = 16
/** What happens this soon after someone acts sounds on their device, in ms; on nobody else's, so that a table of devices does not echo. */
const HEARD_FOR = 3000

/** Something that happened, shown over a fighter after a delay. */
interface Float extends Fx {
  delay: number
}

/** A card played that asks something first, on its target, waiting for the answer. */
interface Asking {
  card: CardView
  targetId: string | null
  spec: Choice
}

interface Props {
  combat: CombatView
  seats: SeatView[]
  viewer: Actor
  /** Resolves with why the action was refused, or null. */
  act(action: Action): Promise<string | null>
}

export function Battle({ combat, seats, viewer, act }: Props) {
  const active = combat.fighters.find((fighter) => fighter.id === combat.order[combat.turn])!
  const mine = !combat.winner && mayPlay(viewer, active)
  const [busy, setBusy] = useState(false)
  /** Why the last action was refused, numbered so that the same reason twice shows twice. */
  const [problem, setProblem] = useState<{ text: string; n: number } | null>(null)
  /** The card chosen by a click, a tap, or a key, waiting for its target. */
  const [selected, setSelected] = useState<string | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  /** The fighter the card in play points at. */
  const [aimed, setAimed] = useState<string | null>(null)
  /** Cards played, on their way to their targets until the master has taken them. */
  const [flights, setFlights] = useState<Flight[]>([])
  const [asking, setAsking] = useState<Asking | null>(null)
  /** When the last card played lands, and when this viewer last acted (ms since 1970). */
  const landing = useRef(0)
  const acted = useRef(0)
  const floats = useFloats(combat.fx, landing, acted)

  // A new turn begins with no card chosen.
  useEffect(() => {
    setSelected(null)
    setDrag(null)
    setAimed(null)
    setAsking(null)
  }, [active.id])

  useEffect(() => {
    if (!problem) return
    const timer = setTimeout(() => setProblem(null), 4000)
    return () => clearTimeout(timer)
  }, [problem])

  // Every fighter holds a hand between turns: a player sees theirs while they wait for their turn.
  const own = viewer.kind === 'seat' ? combat.fighters.find((fighter) => fighter.seat === viewer.id && !fighter.owner) : undefined
  const holder = active.hand ? active : !combat.winner && own?.hand ? own : null
  const hand = mine ? (active.hand ?? []) : []
  const find = (uid: string | null | undefined) => hand.find((card) => card.uid === uid)
  // Mana goes as soon as a card is played, rather than when the master has taken it.
  const mana = active.mana - flights.filter((flight) => find(flight.uid)).reduce((sum, flight) => sum + flight.cost, 0)
  /** Whom a card is aimed at, with the arrow: none for a card that needs nobody, or only its player. */
  const aimsAt = (card: CardView) => (!card.targets || (card.targets.length === 1 && card.targets[0] === active.id) ? [] : card.targets)
  const phrase = (card: CardView) =>
    targetPhrase(
      active,
      combat.fighters.filter((fighter) => card.targets?.includes(fighter.id)),
    )

  // The card in play, held out of the hand or chosen, and whom it can go to.
  const card = drag ? (drag.out ? find(drag.uid) : undefined) : find(selected)
  const targets = card?.targets ?? []

  async function send(action: Action) {
    setSelected(null)
    setBusy(true)
    acted.current = Date.now()
    const error = await act(action)
    acted.current = Date.now()
    if (error) refuse(error)
    setBusy(false)
  }

  function refuse(text: string) {
    playSound('reject')
    setProblem({ text, n: Date.now() })
  }

  /** Plays a card: it flies to its target at once, and back to the hand if the master refuses it. A card that asks something asks first. */
  function play(card: CardView, targetId: string | null, answer?: Answer) {
    setSelected(null)
    if (card.cost > mana) return refuse('Not enough mana.')
    if (card.blocked) return refuse(card.blocked)
    const spec = targetId ? card.choiceFor?.[targetId] : card.choice
    if (spec && answer === undefined) {
      playSound('pick')
      return setAsking({ card, targetId, spec })
    }
    setProblem(null)
    playSound('play')
    const flight: Flight = { uid: card.uid, cost: card.cost, to: targetId ? middleOf(targetId) : null }
    landing.current = Date.now() + FLIGHT_MS
    acted.current = Date.now()
    setFlights((all) => [...all, flight])
    void act({ type: 'playCard', fighterId: active.id, cardUid: card.uid, targetId: targetId ?? undefined, answer }).then((error) => {
      acted.current = Date.now()
      if (error) {
        refuse(error)
        setFlights((all) => all.filter((f) => f !== flight))
        return
      }
      setTimeout(() => setFlights((all) => all.filter((f) => f !== flight)), Math.max(0, landing.current - Date.now()))
    })
  }

  /** A card picked up, out of the hand or back in it, or let go of. */
  function dragged(next: Drag | null) {
    // A new drag shows its own hints rather than why the last play was refused.
    if (next && !drag) setProblem(null)
    setDrag(next)
  }

  /** A card let go of out of the hand: one that needs no aim plays; any other plays on the fighter it is over, or goes back. */
  function drop(card: CardView, over: string | null) {
    if (aimsAt(card).length === 0) play(card, card.targets?.[0] ?? null)
    else if (over) play(card, over)
    else refuse(card.blocked ?? (card.cost > mana ? 'Not enough mana.' : `Let go of ${card.name} over ${phrase(card)} to play it.`))
  }

  /** A card clicked: chosen, or, chosen already, played if it can go to one fighter only. */
  function choose(card: CardView | null) {
    if (!card) return setSelected(null)
    if (card.uid === selected) {
      const aims = aimsAt(card)
      setSelected(null)
      if (aims.length === 0) play(card, card.targets?.[0] ?? null)
      else if (aims.length === 1) play(card, aims[0])
      return
    }
    if (card.cost > mana) return refuse('Not enough mana.')
    if (card.blocked) return refuse(card.blocked)
    setProblem(null)
    playSound('pick')
    setSelected(card.uid)
  }

  const away = new Set(seats.filter((seat) => !seat.online).map((seat) => seat.id))
  const side = (which: Side) =>
    combat.fighters
      .filter((fighter) => fighter.side === which)
      .map((fighter) => (
        <FighterTile
          key={fighter.id}
          fighter={fighter}
          owner={combat.fighters.find((f) => f.id === fighter.owner)?.name}
          floats={floats.filter((f) => f.at === fighter.id)}
          active={!combat.winner && fighter.id === active.id}
          away={fighter.seat !== null && !fighter.owner && away.has(fighter.seat)}
          targetable={targets.includes(fighter.id)}
          friendly={fighter.side === active.side}
          aimed={aimed === fighter.id}
          onTarget={drag ? undefined : () => card && play(card, fighter.id)}
        />
      ))
  const yours = viewer.kind === 'seat' && active.seat === viewer.id
  const aimedName = combat.fighters.find((fighter) => fighter.id === aimed)?.name
  const hint = !mine
    ? holder && holder !== active
      ? 'Your hand, for your next turn.'
      : ''
    : drag
      ? !drag.out
        ? 'Drag it up out of your hand to play it.'
        : !card
          ? ''
          : card.cost > mana
            ? 'Not enough mana to play it.'
            : card.blocked
              ? card.blocked
              : aimsAt(card).length === 0
                ? 'Let go to play it.'
                : aimedName
                  ? `Let go to play it on ${aimedName}.`
                  : `Let go of it over ${phrase(card)}.`
      : card
        ? aimsAt(card).length === 0
          ? 'Tap it again to play it.'
          : `Choose ${phrase(card)} to play it on.`
        : 'Drag a card out of your hand to play it.'

  return (
    <div className="battle">
      <Initiative combat={combat} />
      <div className="stage">
        <div className="field panel">
          <div className="side party" aria-label="Party">
            {side('party')}
          </div>
          <div className="versus">vs</div>
          <div className="side enemies" aria-label="Enemies">
            {side('enemies')}
          </div>
        </div>
        <section className="tray panel" aria-label="Turn">
          {combat.winner ? (
            <div className={classes('outcome', combat.winner)}>
              <h2>{combat.winner === 'party' ? 'Victory!' : 'Defeat'}</h2>
              <p className="muted">{combat.winner === 'party' ? 'Every enemy is defeated.' : 'The whole party has fallen.'}</p>
              {viewer.kind === 'master' ? (
                <button className="primary" disabled={busy} onClick={() => void send({ type: 'endCombat' })}>
                  Back to the lobby
                </button>
              ) : (
                <p>Waiting for the master.</p>
              )}
            </div>
          ) : (
            <>
              <div className="tray-head">
                {/* The mana and resources of whoever's hand is shown: a player waiting sees their own. */}
                <ManaOrb mana={mine ? mana : (holder ?? active).mana} max={(holder ?? active).maxMana} />
                <Resources fighter={holder ?? active} />
                <div className="turn-label">
                  {yours ? 'Your turn' : `${active.name}'s turn`}
                  {problem ? (
                    <span key={problem.n} className="hint problem" role="alert">
                      {problem.text}
                    </span>
                  ) : (
                    <span className="hint">{hint}</span>
                  )}
                </div>
                {holder && (
                  <span className="piles">
                    Draw {holder.drawCount} · Discard {holder.discardCount}
                    {holder.graveyardCount > 0 && ` · Graveyard ${holder.graveyardCount}`}
                  </span>
                )}
                {mine && (
                  <button className="primary" disabled={busy} onClick={() => void send({ type: 'endTurn', fighterId: active.id })}>
                    End turn
                  </button>
                )}
                {!mine && mayEndTurn(viewer, active) && (
                  <button
                    className="ghost small"
                    disabled={busy}
                    onClick={() => {
                      if (confirm(`Skip ${active.name}'s turn?`)) void send({ type: 'endTurn', fighterId: active.id })
                    }}
                  >
                    Skip turn
                  </button>
                )}
              </div>
              {holder?.hand ? (
                <Hand
                  key={holder.id}
                  cards={holder.hand}
                  mine={mine}
                  mana={mine ? mana : holder.mana}
                  selected={selected}
                  drag={drag}
                  aimed={aimed}
                  flights={flights}
                  aimsAt={aimsAt}
                  onDrag={dragged}
                  onAim={setAimed}
                  onDrop={drop}
                  onChoose={choose}
                />
              ) : (
                <p className="waiting">
                  {active.name} is taking their turn, with {active.handCount} {active.handCount === 1 ? 'card' : 'cards'} in hand.
                </p>
              )}
            </>
          )}
        </section>
      </div>
      <Log entries={combat.log} />
      {asking && (
        <ChoiceDialog
          key={asking.card.uid}
          asking={asking}
          onAnswer={(answer) => {
            setAsking(null)
            play(asking.card, asking.targetId, answer)
          }}
          onCancel={() => {
            setAsking(null)
            playSound('reject')
          }}
        />
      )}
    </div>
  )
}

/**
 * What happened to each fighter lately, from the fight's fx: each new one is shown once, after the
 * card played lands, one after another over the same fighter. Its sound plays on this device if
 * this viewer made it happen.
 */
function useFloats(fx: Fx[], landing: RefObject<number>, acted: RefObject<number>): Float[] {
  const [floats, setFloats] = useState<Float[]>([])
  const seen = useRef(fx.at(-1)?.n ?? 0)
  useEffect(() => {
    const latest = fx.at(-1)?.n ?? 0
    const fresh = latest < seen.current ? [] : fx.filter((f) => f.n > seen.current).slice(-MOST_FLOATS)
    seen.current = latest
    if (fresh.length === 0) return
    const now = Date.now()
    const wait = Math.max(0, landing.current - now)
    const each = new Map<string, number>()
    const added = fresh.map((f) => {
      const i = each.get(f.at) ?? 0
      each.set(f.at, i + 1)
      return { ...f, delay: wait + i * STAGGER }
    })
    setFloats((all) => [...all, ...added])
    setTimeout(() => setFloats((all) => all.filter((f) => !added.includes(f))), Math.max(...added.map((f) => f.delay)) + FLOAT_MS)
    if (now - acted.current > HEARD_FOR) return
    const heard = new Set<string>()
    for (const f of added) {
      const sound = soundOf(f)
      if (!sound || heard.has(`${sound}@${f.delay}`)) continue
      heard.add(`${sound}@${f.delay}`)
      setTimeout(() => playSound(sound), f.delay)
    }
  }, [fx, landing, acted])
  return floats
}

function soundOf(f: Fx): Sound | null {
  switch (f.kind) {
    case 'damage':
      return f.text === 'Blocked' ? 'block' : f.amount ? 'hit' : null
    case 'block':
      return 'block'
    case 'heal':
      return 'heal'
    case 'roll':
      return f.text === 'Critical!' ? 'crit' : f.text === 'Miss' ? 'miss' : 'roll'
    default:
      return null
  }
}

function FighterTile(props: {
  fighter: FighterView
  /** For a companion: whose it is. */
  owner?: string
  floats: Float[]
  active: boolean
  away: boolean
  targetable: boolean
  /** On the side of whoever's turn it is. */
  friendly: boolean
  aimed: boolean
  onTarget?(): void
}) {
  const { fighter, owner, floats, active, away, targetable, friendly, aimed, onTarget } = props
  const def = fighterDef(fighter.defId)
  const hit = floats.filter((f) => f.kind === 'damage' && (f.amount ?? 0) > 0).at(-1)
  const kind = owner ? `${owner}'s companion` : fighter.side === 'party' ? def.name : `Level ${def.level ?? 1}`
  const holds = fighter.side === 'enemies' ? `, ${fighter.handCount} ${fighter.handCount === 1 ? 'card' : 'cards'} in hand` : ''
  return (
    <button
      type="button"
      data-fighter={fighter.id}
      className={classes(
        'fighter',
        fighter.side,
        owner && 'companion',
        active && 'active',
        targetable && 'targetable',
        targetable && friendly && 'friend',
        aimed && 'aimed',
        fighter.hp <= 0 && 'dead',
        fighter.block > 0 && 'guarded',
      )}
      disabled={!targetable || !onTarget}
      onClick={onTarget}
      aria-label={`${fighter.name}, ${fighter.hp} of ${fighter.maxHp} HP${fighter.block ? `, ${fighter.block} Block` : ''}, AP ${fighter.ap}${holds}${fighter.statuses.map((s) => `, ${s.name}`).join('')}`}
    >
      {aimed && (
        <span className="reticle" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </span>
      )}
      <span key={hit?.n ?? 0} className={classes('fighter-portrait', hit && 'shake')} style={hit && { animationDelay: `${hit.delay}ms` }}>
        <Portrait look={def.look} hue={def.hue} />
        {holds && (
          <span className="hand-badge" title={holds.slice(2)}>
            {fighter.handCount}
          </span>
        )}
        {fighter.block > 0 && (
          <span className="block-badge" title="Block">
            <BlockIcon />
            <span>{fighter.block}</span>
          </span>
        )}
      </span>
      {floats.map((f) => (
        <FloatText key={f.n} float={f} />
      ))}
      <span className="fighter-name">{fighter.name}</span>
      <span className="fighter-kind">
        {kind}
        {away && ' · away'}
        {fighter.hp <= 0 && ' · down'}
      </span>
      <span className="hp">
        <span className="hp-fill" style={{ width: `${(100 * Math.max(0, fighter.hp)) / fighter.maxHp}%` }} />
        <span className="hp-text">
          {fighter.hp} / {fighter.maxHp}
        </span>
      </span>
      <span className="stats" title={`An attack roll must reach ${fighter.ap} to hit ${fighter.name}. ${fighter.name}'s own attack rolls add ${fighter.attack}.`}>
        AP {fighter.ap}
        {fighter.attack !== 0 && ` · ${fighter.attack < 0 ? '−' : '+'}${Math.abs(fighter.attack)} to hit`}
      </span>
      <Resources fighter={fighter} />
      {fighter.statuses.length > 0 && (
        <span className="statuses">
          {fighter.statuses.map((s, i) => (
            <span key={i} className={classes('status', s.good ? 'good' : 'bad')} title={`${s.text}${s.until ? ` Until ${s.until}'s next turn.` : ''}`}>
              {s.name}
              {s.counted && ` ${s.stacks}`}
            </span>
          ))}
        </span>
      )}
    </button>
  )
}

/** A fighter's resources other than mana, such as Tweets and Prayers. */
function Resources({ fighter }: { fighter: FighterView }) {
  const res = Object.entries(fighter.res)
  if (res.length === 0) return null
  return (
    <span className="res">
      {res.map(([id, n]) => (
        <span key={id} title={`${n} ${resourceName(id, n)}`} aria-label={`${n} ${resourceName(id, n)}`}>
          <ResourceIcon id={id} />
          {n}
        </span>
      ))}
    </span>
  )
}

/** One thing that happened, rising over the fighter it happened to. */
function FloatText({ float }: { float: Float }) {
  const style = { animationDelay: `${float.delay}ms` }
  switch (float.kind) {
    case 'roll': {
      const how = float.text === 'Critical!' ? 'crit' : float.text === 'Miss' ? 'miss' : 'hit'
      return (
        <span className={classes('float roll', how)} style={style}>
          <D20Icon />
          {float.amount}
          <small>{float.text}</small>
        </span>
      )
    }
    case 'damage':
      return (
        <span className={classes('float damage', float.text && 'blocked')} style={style}>
          {float.text ?? `−${float.amount}`}
        </span>
      )
    case 'heal':
    case 'block':
      return (
        <span className={`float ${float.kind}`} style={style}>
          +{float.amount}
        </span>
      )
    case 'mana':
      return (
        <span className="float mana" style={style}>
          {(float.amount ?? 0) > 0 ? '+' : '−'}
          {Math.abs(float.amount ?? 0)} mana
        </span>
      )
    case 'status':
      return (
        <span className="float status" style={style}>
          {float.text}
        </span>
      )
  }
}

/** What a card asks when it is played: one of some options, or points to spread over some parts. */
function ChoiceDialog({ asking, onAnswer, onCancel }: { asking: Asking; onAnswer(answer: Answer): void; onCancel(): void }) {
  const { spec, card } = asking
  const [values, setValues] = useState<Record<string, number>>(() => (spec.kind === 'spread' ? Object.fromEntries(spec.parts.map((part) => [part.id, part.base])) : {}))
  const cancel = useRef(onCancel)
  cancel.current = onCancel

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') cancel.current()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])

  const spent = spec.kind === 'spread' ? spec.parts.reduce((sum, part) => sum + values[part.id] - part.base, 0) : 0
  const left = spec.kind === 'spread' ? spec.points - spent : 0
  const change = (id: string, by: number) => setValues((all) => ({ ...all, [id]: all[id] + by }))

  return (
    <div className="dialog-backdrop" onClick={(event) => event.target === event.currentTarget && onCancel()}>
      <div className="dialog panel" role="dialog" aria-modal="true" aria-label={spec.title}>
        <h2>{spec.title}</h2>
        {spec.kind === 'pick' ? (
          <div className="options">
            {spec.options.map((option, i) => (
              <button key={option.id} className="option" autoFocus={i === 0} onClick={() => onAnswer(option.id)}>
                <strong>{option.name}</strong>
                <span>{option.text}</span>
              </button>
            ))}
          </div>
        ) : (
          <>
            <p className="muted">
              {left} of {spec.points} to spend: each makes one number bigger.
            </p>
            <div className="parts">
              {spec.parts.map((part) => (
                <div key={part.id} className="part">
                  <span>{part.name}</span>
                  <button className="small" aria-label={`Less ${part.name}`} disabled={values[part.id] <= part.base} onClick={() => change(part.id, -1)}>
                    −
                  </button>
                  <strong>{values[part.id]}</strong>
                  <button className="small" aria-label={`More ${part.name}`} disabled={left <= 0} onClick={() => change(part.id, 1)}>
                    +
                  </button>
                </div>
              ))}
            </div>
            {spec.formula && <p className="formula">{spec.formula.replace(/\{(\w+)\}/g, (_, id: string) => String(values[id] ?? '?'))}</p>}
            <button className="primary" autoFocus onClick={() => onAnswer(values)}>
              Play {card.name}
            </button>
          </>
        )}
        <button className="ghost small" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  )
}

function Initiative({ combat }: { combat: CombatView }) {
  return (
    <ol className="initiative panel" aria-label="Initiative order">
      <li className="round">Round {combat.round}</li>
      {combat.order.map((id, i) => {
        const fighter = combat.fighters.find((f) => f.id === id)!
        return (
          <li key={id} className={classes('chip', fighter.side, i === combat.turn && !combat.winner && 'active', fighter.hp <= 0 && 'dead')}>
            <Avatar defId={fighter.defId} />
            {fighter.name}
          </li>
        )
      })}
    </ol>
  )
}

function Log({ entries }: { entries: CombatView['log'] }) {
  return (
    <section className="log panel" aria-label="Combat log">
      <h3>Log</h3>
      <ol>
        {entries
          .slice(-40)
          .reverse()
          .map((entry) => (
            <li key={entry.n}>{entry.text}</li>
          ))}
      </ol>
    </section>
  )
}
