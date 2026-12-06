// The hand of the fighter whose turn it is, fanned out as in Slay the Spire 2, and how its cards
// are played (human/design.md section 1). Drag a card out of the hand: a card without a target, or
// whose only target is its player, plays when let go anywhere out of it; any other card held out
// of the hand points an arrow, and plays when let go over a fighter it may go to, or goes back to
// the hand. A click, a tap, or a key chooses a card instead, to play by choosing its target.

import { useEffect, useLayoutEffect, useState, type MouseEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { createPortal } from 'react-dom'
import type { CardView } from '../game/combat'
import { CardFace } from './Card'
import { classes } from './common'
import { playSound, wakeSound } from './sound'

export interface Point {
  x: number
  y: number
}

/** The card being dragged, and whether it is out of the hand, where letting go of it plays it. */
export interface Drag {
  uid: string
  out: boolean
}

/** A card played, on its way to the middle of the fighter it was played on (a point on the page). */
export interface Flight {
  uid: string
  /** The mana it took. */
  cost: number
  to: Point | null
}

/** How long a played card takes to reach its target, in ms: as .hand-card.leaving in styles.css. */
export const FLIGHT_MS = 300

/** A card's size, and how far below the top of the hand it rests, in em of the hand's font size, as in styles.css. */
const CARD_W = 8.8
const CARD_H = 12.4
const CARD_TOP = 2
/** A card under the pointer, or chosen, rises by this share of its height, and grows. */
const LIFT = 0.22
const LIFTED = 1.12
/** How much a dragged card grows. */
const HELD = 1.06
/** How quickly a dragged card catches up with the pointer: the larger, the tighter. */
const FOLLOW = 22
/** How far, in px, a press on a card moves before it is a drag rather than a click. */
const SLOP = 6
/** The marks of the aiming arrow's shaft: at most this many, this far apart in px. */
const MARKS = 48
const MARK_GAP = 22

/** Where a card is drawn: its middle's offset from where a card's middle rests in the middle of the hand, its tilt in degrees, and its scale. */
interface Pose {
  x: number
  y: number
  angle: number
  scale: number
}

/** The hand's width and the size of its cards, in px. */
interface Size {
  width: number
  cardW: number
  cardH: number
  top: number
}

interface Props {
  cards: CardView[]
  /** Whether the viewer plays these cards now. */
  mine: boolean
  /** The mana left to spend: cards that cost more are dim. */
  mana: number
  selected: string | null
  drag: Drag | null
  /** The fighter the card in play points at. */
  aimed: string | null
  flights: Flight[]
  /** The fighters a card is aimed at, of which it is played on one; none for a card that needs no aim. */
  aimsAt(card: CardView): string[]
  onDrag(drag: Drag | null): void
  /** The fighter an aimed card points at now, if any. */
  onAim(fighterId: string | null): void
  /** A card let go of out of the hand, over the fighter it was aimed at, if any. */
  onDrop(card: CardView, aimed: string | null): void
  /** A card clicked, tapped, or pressed with a key; null to choose none. */
  onChoose(card: CardView | null): void
}

export function Hand(props: Props) {
  const { cards, mine, mana, selected, drag, aimed, flights } = props
  const [gesture] = useState(() => new Gesture())
  const [size, setSize] = useState<Size | null>(null)
  const [hover, setHover] = useState<string | null>(null)

  const flying = new Map(flights.map((flight) => [flight.uid, flight]))
  const shown = withLeaving(gesture.shown, cards, flying)
  const laid = shown.filter((card) => !flying.has(card.uid) && card.uid !== drag?.uid)
  const lifted = selected ?? (drag ? null : hover)
  const poses = size ? fan(laid, size, lifted) : new Map<string, Pose>()
  const origin = gesture.hand && size ? originOf(gesture.hand, size) : null
  const chosen = mine && selected ? cards.find((card) => card.uid === selected) : undefined
  const chosenAims = chosen ? props.aimsAt(chosen).join() : ''

  useLayoutEffect(() => {
    gesture.live = { props, size, poses }
    gesture.shown = shown
    // React has just taken the transform off a card picked up: put back where the drag has it.
    if (gesture.press?.dragging) gesture.press.el.style.transform = transformOf(gesture.press.pose)
  })

  useLayoutEffect(() => {
    const hand = gesture.hand!
    const measure = () => {
      const em = parseFloat(getComputedStyle(hand).fontSize)
      const next = { width: hand.clientWidth, cardW: CARD_W * em, cardH: CARD_H * em, top: CARD_TOP * em }
      setSize((old) => (old && old.width === next.width && old.cardW === next.cardW ? old : next))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(hand)
    return () => observer.disconnect()
  }, [gesture])

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (gesture.press) gesture.cancel()
      else gesture.live.props.onChoose(null)
    }
    // The other mouse button puts back a card being dragged, or chosen.
    const menu = (event: globalThis.MouseEvent) => {
      if (!gesture.press?.dragging && !gesture.live.props.selected) return
      event.preventDefault()
      if (gesture.press) gesture.cancel()
      else gesture.live.props.onChoose(null)
    }
    const blur = () => gesture.cancel()
    window.addEventListener('keydown', key)
    window.addEventListener('contextmenu', menu)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('contextmenu', menu)
      window.removeEventListener('blur', blur)
      gesture.cancel()
      gesture.stop()
    }
  }, [gesture])

  // A card chosen by a click waits for its target: a mouse points the arrow at it, and a click
  // anywhere but on a card or a fighter puts the card back (scrolling the page does not).
  useEffect(() => {
    if (!chosen) return
    const away = (event: globalThis.MouseEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest('.hand-card, [data-fighter]')) gesture.live.props.onChoose(null)
    }
    const move = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || gesture.press?.dragging || !chosenAims) return
      gesture.pointer = { x: event.clientX, y: event.clientY }
      gesture.aim(fighterAt(gesture.pointer, chosenAims.split(',')))
      gesture.run()
    }
    window.addEventListener('click', away, true)
    window.addEventListener('pointermove', move)
    return () => {
      window.removeEventListener('click', away, true)
      window.removeEventListener('pointermove', move)
      gesture.pointer = null
      gesture.aim(null)
      gesture.run()
    }
  }, [gesture, chosen?.uid, chosenAims])

  function choose(event: MouseEvent, card: CardView) {
    // The click that ends a drag is no choice; a key's click (detail 0) always is.
    if (event.detail !== 0 && gesture.dragged) return
    wakeSound()
    props.onChoose(card)
  }

  return (
    <div className="hand" ref={(el) => void (gesture.hand = el)}>
      {shown.map((card) => {
        const flight = flying.get(card.uid)
        const held = drag?.uid === card.uid
        const affordable = card.cost <= mana
        const playable = mine && affordable && !card.blocked
        // Letting go of it now plays it.
        const ready = held && drag?.out && playable && (aimed !== null || props.aimsAt(card).length === 0)
        const pose = flight ? leavingPose(flight, origin, size) : held ? undefined : poses.get(card.uid)
        return (
          <div
            key={card.uid}
            className={classes('hand-card', held && 'held', ready && 'ready', flight && 'leaving', card.uid === lifted && 'lifted')}
            style={{
              transform: pose && transformOf(pose),
              opacity: flight ? 0 : undefined,
              zIndex: held ? 100 : flight ? 90 : card.uid === lifted ? 60 : laid.indexOf(card) + 1,
              visibility: pose || held ? undefined : 'hidden',
            }}
            onPointerDown={mine && !flight ? (event) => gesture.down(event, card) : undefined}
            onPointerEnter={() => setHover(card.uid)}
            onPointerLeave={() => setHover((uid) => (uid === card.uid ? null : uid))}
          >
            <CardFace
              card={card}
              selected={card.uid === selected}
              dim={!playable}
              playable={playable}
              why={mine ? (card.blocked ?? (affordable ? null : 'Not enough mana.')) : null}
              onClick={mine && !flight ? (event) => choose(event, card) : undefined}
            />
          </div>
        )
      })}
      {shown.length === 0 && <p className="waiting">No cards left in hand.</p>}
      {createPortal(
        <svg className="aim-arrow" ref={(el) => void (gesture.arrow = el)} aria-hidden="true">
          {Array.from({ length: MARKS }, (_, i) => (
            <path key={i} className="mark" d="M-8 -9 L6 0 L-8 9 L-3.5 0 Z" />
          ))}
          <path className="head" d="M3 0 L-28 -19 L-20 0 L-28 19 Z" />
        </svg>,
        document.body,
      )}
    </div>
  )
}

interface Press {
  card: CardView
  el: HTMLElement
  pointerId: number
  /** Where it was pressed, on the page rather than the window, as the drag may scroll the page. */
  start: Point
  /** Where the pointer is now. */
  at: Point
  /** Where on the card it was pressed, from the card's middle. */
  grab: Point
  /** Where the card is drawn now. */
  pose: Pose
  dragging: boolean
  out: boolean
  aimed: string | null
}

/**
 * A press on a card, while it lasts, and the frames drawn for it: the card following the pointer,
 * and the aiming arrow. It moves the card and the arrow itself rather than through React, to keep
 * up with the pointer, and tells the Hand's props of each change that the page shows.
 */
class Gesture {
  live!: { props: Props; size: Size | null; poses: Map<string, Pose> }
  shown: CardView[] = []
  hand: HTMLDivElement | null = null
  arrow: SVGSVGElement | null = null
  press: Press | null = null
  /** The mouse, while a card chosen by a click waits for its target. */
  pointer: Point | null = null
  /** Whether the last press on a card became a drag. */
  dragged = false
  private aimed: string | null = null
  private raf = 0
  private last = 0

  down(event: ReactPointerEvent<HTMLElement>, card: CardView) {
    const { size, poses } = this.live
    if (this.press || !size || !this.hand || (event.pointerType === 'mouse' && event.button !== 0)) return
    wakeSound()
    this.dragged = false
    const el = event.currentTarget
    const pose = poseOf(el) ?? poses.get(card.uid) ?? { x: 0, y: 0, angle: 0, scale: 1 }
    const origin = originOf(this.hand, size)
    const at = { x: event.clientX, y: event.clientY }
    const grab = { x: at.x - origin.x - pose.x, y: at.y - origin.y - pose.y }
    const start = { x: at.x + scrollX, y: at.y + scrollY }
    this.press = { card, el, pointerId: event.pointerId, start, at, grab, pose, dragging: false, out: false, aimed: null }
    window.addEventListener('pointermove', this.move)
    window.addEventListener('pointerup', this.up)
    window.addEventListener('pointercancel', this.cancel)
  }

  private move = (event: PointerEvent) => {
    const press = this.press
    if (!press || event.pointerId !== press.pointerId) return
    press.at = { x: event.clientX, y: event.clientY }
    if (!press.dragging) {
      if (Math.hypot(press.at.x + scrollX - press.start.x, press.at.y + scrollY - press.start.y) < SLOP) return
      press.dragging = true
      this.dragged = true
      // A drag takes over from a card chosen by a click, and its arrow.
      this.pointer = null
      this.aimed = null
      playSound('pick')
      getSelection()?.removeAllRanges()
      document.documentElement.classList.add('dragging')
      this.live.props.onChoose(null)
      this.live.props.onDrag({ uid: press.card.uid, out: false })
      this.run()
    }
    this.track()
  }

  private up = (event: PointerEvent) => {
    const press = this.press
    if (!press || event.pointerId !== press.pointerId) return
    wakeSound()
    if (press.dragging) {
      press.at = { x: event.clientX, y: event.clientY }
      this.track()
    }
    this.end(press.out)
  }

  /** Puts the card being dragged back in the hand. */
  cancel = () => {
    if (this.press) this.end(false)
  }

  /** Whether the card is out of the hand, and which fighter it points at: told to the page when they change. */
  private track() {
    const press = this.press!
    const { size, props } = this.live
    if (!size || !this.hand) return
    // Out of the hand: above the top of the cards resting in it, and well above where the drag began.
    const line = Math.min(this.hand.getBoundingClientRect().top + size.top, press.start.y - scrollY - size.cardH * 0.25)
    const out = press.at.y < line
    const aimed = out ? fighterAt(press.at, props.aimsAt(press.card)) : null
    if (out !== press.out) {
      press.out = out
      props.onDrag({ uid: press.card.uid, out })
    }
    if (aimed !== press.aimed) {
      press.aimed = aimed
      props.onAim(aimed)
    }
  }

  /** Lets go of the card, which plays it if it is let go of out of the hand. */
  private end(drop: boolean) {
    const press = this.press!
    this.press = null
    window.removeEventListener('pointermove', this.move)
    window.removeEventListener('pointerup', this.up)
    window.removeEventListener('pointercancel', this.cancel)
    document.documentElement.classList.remove('dragging', 'aiming')
    if (press.dragging) {
      const { props } = this.live
      if (drop) props.onDrop(press.card, press.aimed)
      props.onAim(null)
      props.onDrag(null)
    }
    this.run()
  }

  /** The fighter that a chosen card, aimed with the mouse, points at. */
  aim(fighterId: string | null) {
    if (fighterId === this.aimed || this.press?.dragging) return
    this.aimed = fighterId
    this.live.props.onAim(fighterId)
  }

  /** Draws frames while a card is dragged or the arrow is up, and stops when neither is. */
  run() {
    const wanted = !!this.press?.dragging || !!this.pointer
    if (wanted && !this.raf) {
      this.last = performance.now()
      this.raf = requestAnimationFrame(this.frame)
    } else if (!wanted && this.raf) {
      this.stop()
    }
  }

  stop() {
    cancelAnimationFrame(this.raf)
    this.raf = 0
    drawArrow(this.arrow, null, null, false, 0)
    document.documentElement.classList.remove('aiming')
  }

  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame)
    const dt = Math.min(0.05, (now - this.last) / 1000)
    this.last = now
    const { size, props, poses } = this.live
    if (!size || !this.hand) return
    const press = this.press
    if (press?.dragging) {
      // Near the top of the window a drag scrolls up, to fighters out of sight on a small screen;
      // near the bottom, while the hand is out of sight, back down to it.
      const edge = 60
      const up = Math.max(0, edge - press.at.y) / edge
      const down = this.hand.getBoundingClientRect().top > innerHeight - size.cardH / 2 ? Math.max(0, press.at.y - innerHeight + edge) / edge : 0
      if (up || down) {
        window.scrollBy(0, (down - up) * 900 * dt)
        this.track()
      }
    }
    const origin = originOf(this.hand, size)
    let from: Point | null = null
    let to: Point | null = null
    let locked = false
    if (press?.dragging) {
      // Out of the hand, a card that needs a target waits low in the middle while an arrow points it;
      // any other card follows the pointer, leaning the way it moves.
      const aiming = press.out && props.aimsAt(press.card).length > 0
      const goal = aiming
        ? { x: 0, y: -size.cardH * LIFT, angle: 0, scale: LIFTED }
        : { x: press.at.x - origin.x - press.grab.x, y: press.at.y - origin.y - press.grab.y, angle: 0, scale: HELD }
      const pose = press.pose
      const k = 1 - Math.exp(-dt * FOLLOW)
      const lean = aiming ? 0 : clamp((goal.x - pose.x) * 0.06, -10, 10)
      pose.x += (goal.x - pose.x) * k
      pose.y += (goal.y - pose.y) * k
      pose.scale += (goal.scale - pose.scale) * k
      pose.angle += (lean - pose.angle) * k
      press.el.style.transform = transformOf(pose)
      if (aiming) {
        from = { x: origin.x + pose.x, y: origin.y + pose.y - (size.cardH * pose.scale) / 2 }
        to = press.at
        locked = press.aimed !== null
      }
    } else if (this.pointer && props.selected) {
      const pose = poses.get(props.selected)
      if (pose) {
        from = { x: origin.x + pose.x, y: origin.y + pose.y - (size.cardH * pose.scale) / 2 }
        to = this.pointer
        locked = this.aimed !== null
      }
    }
    // The arrow's head stands in for the pointer while it is up.
    document.documentElement.classList.toggle('aiming', drawArrow(this.arrow, from, to, locked, now))
  }
}

/** The hand as shown: its cards, and the cards played from it that are still on their way, where they were. */
function withLeaving(before: CardView[], cards: CardView[], flying: Map<string, Flight>): CardView[] {
  const shown = [...cards]
  before.forEach((card, i) => {
    if (flying.has(card.uid) && !cards.some((c) => c.uid === card.uid)) shown.splice(Math.min(i, shown.length), 0, card)
  })
  return shown
}

/**
 * Where each card in the hand rests: side by side along an arc, overlapping when they must to fit,
 * with the lifted card risen, upright, and larger, and its neighbours moved aside to show it.
 */
function fan(cards: CardView[], size: Size, lifted: string | null): Map<string, Pose> {
  const n = cards.length
  // Where there is room, a card covers no more of the next than its margin, so its rules text shows.
  const spacing = n > 1 ? Math.min(size.cardW * 0.96, (size.width - size.cardW) / (n - 1)) : 0
  /** The turn between neighbours, in degrees. */
  const step = n > 1 ? Math.min(3.5, 22 / (n - 1)) : 0
  /** Each card is lower than the middle by this times the square of how many places it is from it: an arc, kept shallow. */
  const drop = n > 2 ? Math.min((spacing * step * Math.PI) / 360, (0.12 * size.cardH) / ((n - 1) / 2) ** 2) : 0
  const at = cards.findIndex((card) => card.uid === lifted)
  const aside = Math.max(0, (size.cardW * (1 + LIFTED)) / 2 + 6 - spacing)
  return new Map(
    cards.map((card, i) => {
      const c = i - (n - 1) / 2
      if (i === at) return [card.uid, { x: c * spacing, y: -size.cardH * LIFT, angle: 0, scale: LIFTED }]
      const away = at < 0 ? 0 : Math.sign(i - at) * aside * ([0, 1, 0.55][Math.abs(i - at)] ?? 0.3)
      return [card.uid, { x: c * spacing + away, y: c * c * drop, angle: c * step, scale: 1 }]
    }),
  )
}

/** Where a played card flies: shrinking onto the middle of its target, or, without one, up and away. */
function leavingPose(flight: Flight, origin: Point | null, size: Size | null): Pose | undefined {
  if (!origin || !size) return undefined
  if (!flight.to) return { x: 0, y: -size.cardH * 1.2, angle: 0, scale: 0.6 }
  return { x: flight.to.x - origin.x, y: flight.to.y - origin.y, angle: 0, scale: 0.35 }
}

/** The point on the page where a card's middle rests in the middle of the hand. */
function originOf(hand: HTMLElement, size: Size): Point {
  const rect = hand.getBoundingClientRect()
  return { x: rect.left + rect.width / 2, y: rect.top + size.top + size.cardH / 2 }
}

function transformOf({ x, y, angle, scale }: Pose): string {
  return `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${angle.toFixed(2)}deg) scale(${scale.toFixed(3)})`
}

/** Where a card is drawn this moment, part way through a transition, as a transform of transformOf()'s shape. */
function poseOf(el: HTMLElement): Pose | null {
  const transform = getComputedStyle(el).transform
  if (!transform || transform === 'none') return null
  const m = new DOMMatrixReadOnly(transform)
  return { x: m.e, y: m.f, angle: (Math.atan2(m.b, m.a) * 180) / Math.PI, scale: Math.hypot(m.a, m.b) }
}

/** The fighter, of those given, whose tile is under a point. */
function fighterAt(point: Point, ids: string[]): string | null {
  for (const id of ids) {
    const rect = document.querySelector(`[data-fighter="${id}"]`)?.getBoundingClientRect()
    if (rect && point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom) return id
  }
  return null
}

/** The middle of a fighter's portrait, on the page. */
export function middleOf(fighterId: string): Point | null {
  const rect = document.querySelector(`[data-fighter="${fighterId}"] .fighter-portrait`)?.getBoundingClientRect()
  return rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : null
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/**
 * The aiming arrow, as in Slay the Spire: from the top of the card, up and over, down onto the
 * pointer, a shaft of marks drifting toward the head. It turns red when over a target.
 */
function drawArrow(svg: SVGSVGElement | null, from: Point | null, to: Point | null, locked: boolean, now: number): boolean {
  if (!svg) return false
  const shown = !!from && !!to && Math.hypot(to.x - from.x, to.y - from.y) > 40
  svg.toggleAttribute('data-shown', shown)
  if (!from || !to || !shown) return false
  svg.toggleAttribute('data-locked', locked)
  // Straight at a target above the card; one off to the side it bends over and comes down onto,
  // the more the farther to the side, as if lobbed at it.
  const dx = to.x - from.x
  const dy = to.y - from.y
  const bend = Math.sign(dx) * (Math.PI / 3) * Math.min(1, Math.abs(dx) / Math.max(Math.abs(dy), 1))
  const approach = Math.atan2(dy, dx) + bend
  const reach = Math.hypot(dx, dy) / 2
  const control = { x: to.x - Math.cos(approach) * reach, y: to.y - Math.sin(approach) * reach }
  const at = (t: number) => ({
    x: (1 - t) ** 2 * from.x + 2 * (1 - t) * t * control.x + t * t * to.x,
    y: (1 - t) ** 2 * from.y + 2 * (1 - t) * t * control.y + t * t * to.y,
  })
  const heading = (t: number) =>
    (Math.atan2(2 * (1 - t) * (control.y - from.y) + 2 * t * (to.y - control.y), 2 * (1 - t) * (control.x - from.x) + 2 * t * (to.x - control.x)) * 180) / Math.PI
  const place = (el: Element, t: number, scale: number, opacity: number) => {
    const p = at(t)
    el.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${heading(t).toFixed(1)}) scale(${scale.toFixed(2)})`)
    el.setAttribute('opacity', opacity.toFixed(2))
  }
  // The marks go evenly along the curve, by its length rather than its parameter, drifting toward
  // the head; they fade in at the card and out short of the head.
  const steps = 40
  const lengths = [0]
  for (let i = 1, last = from; i <= steps; i++) {
    const p = at(i / steps)
    lengths.push(lengths[i - 1] + Math.hypot(p.x - last.x, p.y - last.y))
    last = p
  }
  const total = lengths[steps]
  const tAt = (distance: number) => {
    const i = Math.max(1, lengths.findIndex((l) => l >= distance))
    return (i - 1 + (distance - lengths[i - 1]) / (lengths[i] - lengths[i - 1] || 1)) / steps
  }
  const gap = Math.max(MARK_GAP, total / MARKS)
  const end = total - 30
  const drift = ((now / 900) % 1) * gap
  svg.querySelectorAll('.mark').forEach((mark, i) => {
    const distance = i * gap + drift
    const opacity = Math.min(1, distance / gap, (end - distance) / gap)
    if (opacity <= 0) return mark.setAttribute('opacity', '0')
    place(mark, tAt(distance), 0.75 + (0.5 * distance) / total, opacity)
  })
  place(svg.querySelector('.head')!, 1, 1, 1)
  return true
}
