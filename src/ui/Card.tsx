import type { MouseEvent } from 'react'
import { cardDef, describe } from '../game/content'
import { CardArt } from './art'
import { classes } from './common'

interface Props {
  cardId: string
  /** Choosing it; a card without one is only shown. */
  onClick?: (event: MouseEvent) => void
  selected?: boolean
  /** Shown, but not playable now. */
  dim?: boolean
  /** Playable now: it glows, as in Slay the Spire. */
  playable?: boolean
  mini?: boolean
}

export function CardFace({ cardId, onClick, selected, dim, playable, mini }: Props) {
  const card = cardDef(cardId)
  const className = classes('card', card.type, selected && 'selected', dim && 'dim', playable && 'playable', mini && 'mini')
  const face = (
    <>
      <span className="card-cost" aria-label={`Costs ${card.cost}`}>
        {card.cost}
      </span>
      <span className="card-name">{card.name}</span>
      <span className="card-art">
        <CardArt type={card.type} />
      </span>
      <span className="card-type">{card.type}</span>
      <span className="card-text">{describe(card)}</span>
    </>
  )
  return onClick ? (
    <button type="button" className={className} onClick={onClick} aria-pressed={selected}>
      {face}
    </button>
  ) : (
    <span className={className}>{face}</span>
  )
}

/** A deck at a glance: one small card of each kind, with how many of it there are. */
export function Deck({ cards }: { cards: string[] }) {
  const kinds = [...new Set(cards)]
  return (
    <span className="deck">
      {kinds.map((id) => (
        <span key={id} className="deck-card">
          <CardFace cardId={id} mini />
          <span className="count">×{cards.filter((card) => card === id).length}</span>
        </span>
      ))}
    </span>
  )
}
