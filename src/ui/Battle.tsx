import { useEffect, useRef, useState } from 'react'
import type { Side } from '../game/combat'
import { cardDef, fighterDef } from '../game/content'
import { mayEndTurn, mayPlay, type Action, type Actor, type CombatView, type FighterView, type SeatView } from '../game/room'
import { BlockIcon, ManaOrb, Portrait } from './art'
import { CardFace } from './Card'
import { Avatar, classes } from './common'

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
  const [selected, setSelected] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  // A card stays selected only while it is in the hand of the fighter whose turn it is.
  const card = mine ? active.hand?.find((c) => c.uid === selected) : undefined
  const def = card && cardDef(card.cardId)
  const targets = !def
    ? []
    : def.target === 'self'
      ? [active.id]
      : combat.fighters.filter((fighter) => fighter.side !== active.side && fighter.hp > 0).map((fighter) => fighter.id)

  useEffect(() => {
    const deselect = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelected(null)
    }
    window.addEventListener('keydown', deselect)
    return () => window.removeEventListener('keydown', deselect)
  }, [])

  async function send(action: Action) {
    setSelected(null)
    setBusy(true)
    setProblem(await act(action))
    setBusy(false)
  }

  function choose(uid: string) {
    setProblem(null)
    if (uid !== selected) setSelected(uid)
    else if (targets.length === 1) void send({ type: 'playCard', fighterId: active.id, cardUid: uid, targetId: targets[0] })
    else setSelected(null)
  }

  function aim(targetId: string) {
    if (card && !busy) void send({ type: 'playCard', fighterId: active.id, cardUid: card.uid, targetId })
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
          onTarget={() => aim(fighter.id)}
        />
      ))
  const playable = (cardId: string) => mine && !busy && cardDef(cardId).cost <= active.mana
  const yours = viewer.kind === 'seat' && active.seat === viewer.id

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
                <ManaOrb mana={active.mana} max={active.maxMana} />
                <div className="turn-label">
                  {yours ? 'Your turn' : `${active.name}'s turn`}
                  <span className="hint">
                    {!mine ? '' : !card ? 'Choose a card to play.' : targets.length === 1 ? 'Tap it again to play it.' : 'Choose a target.'}
                  </span>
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
              {problem && (
                <p className="banner warn" role="alert">
                  {problem}
                </p>
              )}
              {active.hand ? (
                <div className="hand">
                  {active.hand.map((c) => (
                    <CardFace
                      key={c.uid}
                      cardId={c.cardId}
                      selected={c.uid === card?.uid}
                      dim={!playable(c.cardId)}
                      onClick={playable(c.cardId) ? () => choose(c.uid) : undefined}
                    />
                  ))}
                  {active.hand.length === 0 && <p className="waiting">No cards left in hand.</p>}
                </div>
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

function FighterTile(props: { fighter: FighterView; active: boolean; away: boolean; targetable: boolean; onTarget(): void }) {
  const { fighter, active, away, targetable, onTarget } = props
  const def = fighterDef(fighter.defId)
  const hurt = useChange(fighter.hp)
  const guard = useChange(fighter.block)
  const hit = hurt && hurt.by < 0 ? hurt.n : 0
  return (
    <button
      type="button"
      className={classes('fighter', fighter.side, active && 'active', targetable && 'targetable', fighter.hp <= 0 && 'dead', fighter.block > 0 && 'guarded')}
      disabled={!targetable}
      onClick={onTarget}
      aria-label={`${fighter.name}, ${fighter.hp} of ${fighter.maxHp} HP${fighter.block ? `, ${fighter.block} Block` : ''}`}
    >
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
