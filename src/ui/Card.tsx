// A card's face, as Slay the Spire draws one: its mana cost and any other costs, its name, its
// picture, its type, and its rules text, which shrinks until it fits.

import { useLayoutEffect, useRef, type MouseEvent } from 'react'
import { faceOf, type CardFaceInfo } from '../game/combat'
import { libraryFor, resourceName } from '../game/library'
import { CardArt, ResourceIcon } from './art'
import { classes } from './common'

interface Props {
  card: CardFaceInfo
  /** Choosing it; a card without one is only shown. */
  onClick?: (event: MouseEvent) => void
  selected?: boolean
  /** Shown, but not playable now. */
  dim?: boolean
  /** Playable now: it glows, as in Slay the Spire. */
  playable?: boolean
  /** Why it cannot be played now, shown when the pointer rests on it. */
  why?: string | null
}

/** The rules text starts at this size, in em of the card, and shrinks by STEP until it fits or reaches SMALLEST. */
const TEXT = 0.88
const STEP = 0.04
const SMALLEST = 0.56

export function CardFace({ card, onClick, selected, dim, playable, why }: Props) {
  const box = useRef<HTMLSpanElement>(null)
  const words = useRef<HTMLSpanElement>(null)
  const keywords = card.keywords.length ? `${card.keywords.join('. ')}.` : ''
  // The picture makes room for long rules text, and for a name on two lines.
  const load = keywords.length + card.text.length + (card.name.length > 12 ? 18 : 0)

  // Measured again when the text changes, and when the card is drawn anew: a card that becomes
  // playable, or comes back from being played, is a button in place of a span.
  useLayoutEffect(() => {
    const el = box.current!
    el.style.fontSize = ''
    for (let size = TEXT; words.current!.offsetHeight > el.clientHeight + 1 && size > SMALLEST; ) {
      size = Math.round((size - STEP) * 100) / 100
      el.style.fontSize = `${size}em`
    }
  }, [card.name, card.text, keywords, !!onClick])

  const className = classes(
    'card',
    card.type,
    selected && 'selected',
    dim && 'dim',
    playable && 'playable',
    load > 130 ? 'longest' : load > 72 ? 'longer' : load > 36 && 'long',
  )
  const costs = Object.entries(card.costs)
  const face = (
    <>
      <span className="card-cost" aria-label={`Costs ${card.cost} mana`}>
        {card.cost}
      </span>
      {costs.length > 0 && (
        <span className="card-costs">
          {costs.map(([id, n]) => (
            <span key={id} className="card-res" title={`Takes ${n} ${resourceName(id, n)}`} aria-label={`and ${n} ${resourceName(id, n)}`}>
              <ResourceIcon id={id} />
              {n}
            </span>
          ))}
        </span>
      )}
      {card.custom && (
        <span className="card-new" title="Added to this game by the master's agent">
          New
        </span>
      )}
      <span className="card-name">{card.name}</span>
      <span className="card-art">{card.svg ? <img src={svgSource(card.svg)} alt="" draggable={false} /> : <CardArt art={card.art} type={card.type} />}</span>
      <span className="card-type">{card.type}</span>
      <span className="card-text" ref={box}>
        <span ref={words}>
          {keywords && <b className="card-keywords">{keywords} </b>}
          {card.text}
        </span>
      </span>
    </>
  )
  return onClick ? (
    <button type="button" className={className} onClick={onClick} aria-pressed={selected} title={why ?? undefined}>
      {face}
    </button>
  ) : (
    <span className={className} title={why ?? undefined}>
      {face}
    </span>
  )
}

/** A picture an agent drew for its card, as an image, so that nothing in it runs. */
function svgSource(svg: string): string {
  const named = /^\s*<svg[^>]*\sxmlns=/.test(svg) ? svg : svg.replace(/<svg/, '<svg xmlns="http://www.w3.org/2000/svg"')
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(named)}`
}

/** A deck: one card of each kind, with how many of it there are. */
export function Deck({ cards }: { cards: string[] }) {
  const lib = libraryFor([])
  return (
    <span className="deck">
      {[...new Set(cards)].map((id) => {
        const count = cards.filter((card) => card === id).length
        return (
          <span key={id} className="deck-card">
            <CardFace card={faceOf(lib.card(id))} />
            {count > 1 && <span className="count">×{count}</span>}
          </span>
        )
      })}
    </span>
  )
}
