import { useEffect, useRef, useState } from 'react'
import type { CardInstance, Side } from '../game/combat'
import { cardDef, fighterDef } from '../game/content'
import { mayEndTurn, mayPlay, type Action, type Actor, type CombatView, type FighterView, type SeatView } from '../game/room'
import { BlockIcon, ManaOrb, Portrait } from './art'
import { Avatar, classes } from './common'
import { FLIGHT_MS, Hand, middleOf, type Drag, type Flight } from './Hand'
import { playSound } from './sound'

interface Props {
  combat: CombatView
  seats: SeatView[]
  viewer: Actor
  /** Resolves with why the action was refused, or null. */
  act(action: Action): Promise<string | null>
}

/** A fight, as a player or the master sees it. Each plays the cards of the fighters that are theirs, when their turns come. */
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

  // A new turn begins with no card chosen.
  useEffect(() => {
    setSelected(null)
    setDrag(null)
    setAimed(null)
  }, [active.id])

  useEffect(() => {
    if (!problem) return
    const timer = setTimeout(() => setProblem(null), 4000)
    return () => clearTimeout(timer)
  }, [problem])

  const hand = mine ? (active.hand ?? []) : []
  const find = (uid: string | null | undefined) => hand.find((card) => card.uid === uid)
  // Mana goes as soon as a card is played, rather than when the master has taken it.
  const mana = active.mana - flights.filter((flight) => find(flight.uid)).reduce((sum, flight) => sum + cardDef(flight.cardId).cost, 0)
  const opponents = combat.fighters.filter((fighter) => fighter.side !== active.side && fighter.hp > 0)
  const aimsAt = (cardId: string) => (cardDef(cardId).target === 'opponent' ? opponents.map((fighter) => fighter.id) : [])

  // The card in play, held out of the hand or chosen, and whom it can go to.
  const card = drag ? (drag.out ? find(drag.uid) : undefined) : find(selected)
  const def = card && cardDef(card.cardId)
  const targets = !def ? [] : def.target === 'self' ? [active.id] : aimsAt(def.id)

  async function send(action: Action) {
    setSelected(null)
    setBusy(true)
    const error = await act(action)
    if (error) refuse(error)
    setBusy(false)
  }

  function refuse(text: string) {
    playSound('reject')
    setProblem({ text, n: Date.now() })
  }

  /** Plays a card: it flies to its target at once, and back to the hand if the master refuses it. */
  function play(card: CardInstance, targetId: string) {
    const def = cardDef(card.cardId)
    setSelected(null)
    if (def.cost > mana) return refuse('Not enough mana.')
    setProblem(null)
    playSound('play')
    const flight: Flight = { uid: card.uid, cardId: card.cardId, to: middleOf(targetId) }
    const lands = Date.now() + FLIGHT_MS
    setFlights((all) => [...all, flight])
    void act({ type: 'playCard', fighterId: active.id, cardUid: card.uid, targetId }).then((error) => {
      if (error) {
        refuse(error)
        setFlights((all) => all.filter((f) => f !== flight))
        return
      }
      setTimeout(
        () => {
          playSound(def.effects.some((effect) => effect.kind === 'damage') ? 'hit' : 'block')
          setFlights((all) => all.filter((f) => f !== flight))
        },
        Math.max(0, lands - Date.now()),
      )
    })
  }

  /** A card picked up, out of the hand or back in it, or let go of. */
  function dragged(next: Drag | null) {
    // A new drag shows its own hints rather than why the last play was refused.
    if (next && !drag) setProblem(null)
    setDrag(next)
  }

  /** A card let go of out of the hand: one that needs no target plays; an attack plays on the opponent it is over, or goes back. */
  function drop(card: CardInstance, over: string | null) {
    const def = cardDef(card.cardId)
    if (def.cost > mana) refuse('Not enough mana.')
    else if (def.target === 'self') play(card, active.id)
    else if (over) play(card, over)
    else refuse(`Let go of ${def.name} over ${active.side === 'party' ? 'an enemy' : 'one of the party'} to play it.`)
  }

  /** A card clicked: chosen, or, chosen already, played if it can go to one fighter only. */
  function choose(card: CardInstance | null) {
    if (!card) return setSelected(null)
    if (card.uid === selected) {
      const to = cardDef(card.cardId).target === 'self' ? [active.id] : aimsAt(card.cardId)
      setSelected(null)
      if (to.length === 1) play(card, to[0])
      return
    }
    if (cardDef(card.cardId).cost > mana) return refuse('Not enough mana.')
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
          active={!combat.winner && fighter.id === active.id}
          away={fighter.seat !== null && away.has(fighter.seat)}
          targetable={targets.includes(fighter.id)}
          aimed={aimed === fighter.id}
          onTarget={drag ? undefined : () => card && play(card, fighter.id)}
        />
      ))
  const yours = viewer.kind === 'seat' && active.seat === viewer.id
  const aimedName = combat.fighters.find((fighter) => fighter.id === aimed)?.name
  const hint = !mine
    ? ''
    : drag
      ? !drag.out
        ? 'Drag it up out of your hand to play it.'
        : def && def.cost > mana
          ? 'Not enough mana to play it.'
          : def?.target === 'self'
          ? 'Let go to play it.'
          : aimedName
            ? `Let go to play it on ${aimedName}.`
            : 'Let go of it over its target.'
      : def
        ? def.target === 'self'
          ? 'Tap it again to play it.'
          : 'Choose its target.'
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
                <ManaOrb mana={mine ? mana : active.mana} max={active.maxMana} />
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
                <span className="piles">
                  Draw {active.drawCount} · Discard {active.discardCount}
                </span>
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
              {active.hand ? (
                <Hand
                  key={active.id}
                  cards={active.hand}
                  mine={mine}
                  mana={mine ? mana : active.mana}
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
    </div>
  )
}

function FighterTile(props: { fighter: FighterView; active: boolean; away: boolean; targetable: boolean; aimed: boolean; onTarget?(): void }) {
  const { fighter, active, away, targetable, aimed, onTarget } = props
  const def = fighterDef(fighter.defId)
  const hurt = useChange(fighter.hp)
  const guard = useChange(fighter.block)
  const hit = hurt && hurt.by < 0 ? hurt.n : 0
  return (
    <button
      type="button"
      data-fighter={fighter.id}
      className={classes(
        'fighter',
        fighter.side,
        active && 'active',
        targetable && 'targetable',
        aimed && 'aimed',
        fighter.hp <= 0 && 'dead',
        fighter.block > 0 && 'guarded',
      )}
      disabled={!targetable || !onTarget}
      onClick={onTarget}
      aria-label={`${fighter.name}, ${fighter.hp} of ${fighter.maxHp} HP${fighter.block ? `, ${fighter.block} Block` : ''}`}
    >
      {aimed && (
        <span className="reticle" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </span>
      )}
      <span key={hit} className={classes('fighter-portrait', hit > 0 && 'shake')}>
        <Portrait look={def.look} hue={def.hue} />
        {fighter.block > 0 && (
          <span className="block-badge" title="Block">
            <BlockIcon />
            <span>{fighter.block}</span>
          </span>
        )}
      </span>
      {hit > 0 && (
        <span key={`hurt${hit}`} className="float damage">
          {hurt!.by}
        </span>
      )}
      {guard && guard.by > 0 && (
        <span key={`guard${guard.n}`} className="float block">
          +{guard.by}
        </span>
      )}
      <span className="fighter-name">{fighter.name}</span>
      <span className="fighter-kind">
        {fighter.side === 'party' ? def.name : `${fighter.handCount} in hand`}
        {away && ' · away'}
        {fighter.hp <= 0 && ' · down'}
      </span>
      <span className="hp">
        <span className="hp-fill" style={{ width: `${(100 * fighter.hp) / fighter.maxHp}%` }} />
        <span className="hp-text">
          {fighter.hp} / {fighter.maxHp}
        </span>
      </span>
    </button>
  )
}

/** How a number last changed, numbered so that each change shows once. */
function useChange(value: number) {
  const last = useRef(value)
  const [change, setChange] = useState<{ n: number; by: number } | null>(null)
  useEffect(() => {
    const by = value - last.current
    last.current = value
    if (by !== 0) setChange((previous) => ({ n: (previous?.n ?? 0) + 1, by }))
  }, [value])
  return change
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
