// Every picture in the game is drawn here, in code (human/design.md: no generated images).

import { useId, type ReactNode } from 'react'
import type { CardType, Look } from '../game/content'

interface Paint {
  base: string
  dark: string
  light: string
  glow: string
}

function paint(hue: number): Paint {
  return {
    base: `hsl(${hue} 52% 46%)`,
    dark: `hsl(${hue} 45% 22%)`,
    light: `hsl(${hue} 70% 72%)`,
    glow: `hsl(${hue} 100% 74%)`,
  }
}

const STEEL = '#c3c9d2'
const STEEL_DARK = '#8b929d'
const SKIN = '#e8c39e'
const BONE = '#f3ead2'
const INK = '#14121b'
const GOLD = '#d9ab4c'

/** An id for a gradient or clip path that no other picture on the page has. */
function useSvgId() {
  return useId().replace(/[^\w-]/g, '')
}

/** A five-pointed star's points. */
function star(cx: number, cy: number, r: number): string {
  return Array.from({ length: 10 }, (_, i) => {
    const angle = (Math.PI / 5) * i - Math.PI / 2
    const radius = i % 2 ? r * 0.42 : r
    return `${(cx + radius * Math.cos(angle)).toFixed(1)},${(cy + radius * Math.sin(angle)).toFixed(1)}`
  }).join(' ')
}

const FIGURES: Record<Look, (p: Paint) => ReactNode> = {
  knight: (p) => (
    <>
      <path d="M6 106 C8 82 26 72 50 72 C74 72 92 82 94 106 Z" fill={STEEL_DARK} />
      <path d="M34 106 L37 75 L63 75 L66 106 Z" fill={p.base} />
      <path d="M50 79 L50 106 M42 91 L58 91" stroke={p.light} strokeWidth="2.5" />
      <path d="M50 24 C55 8 74 2 86 12 C75 11 66 16 60 30 Z" fill={p.base} />
      <path d="M53 22 C59 11 70 7 80 11" stroke={p.light} strokeWidth="2" fill="none" strokeLinecap="round" />
      <path d="M29 60 C27 33 37 21 50 21 C63 21 73 33 71 60 C71 70 62 77 50 77 C38 77 29 70 29 60 Z" fill={STEEL} />
      <path d="M50 21 C63 21 73 33 71 60 C71 70 62 77 50 77 Z" fill={STEEL_DARK} opacity="0.45" />
      <path d="M50 23 L50 44" stroke="#eef1f5" strokeWidth="3" strokeLinecap="round" />
      <rect x="33" y="44" width="34" height="6" rx="3" fill={INK} />
      <path d="M43 58 L43 68 M50 58 L50 70 M57 58 L57 68" stroke={INK} strokeWidth="2.5" strokeLinecap="round" />
    </>
  ),
  rogue: (p) => (
    <>
      <path d="M6 106 C8 80 28 68 50 68 C72 68 92 80 94 106 Z" fill={p.dark} />
      <path d="M21 74 C17 42 30 15 50 13 C70 15 83 42 79 74 C71 66 61 63 50 63 C39 63 29 66 21 74 Z" fill={p.base} />
      <path d="M50 13 C70 15 83 42 79 74 C71 66 61 63 50 63 Z" fill={p.dark} opacity="0.35" />
      <path d="M32 65 C30 43 38 29 50 29 C62 29 70 43 68 65 C61 71 39 71 32 65 Z" fill={INK} />
      <ellipse cx="42" cy="49" rx="4.5" ry="2.2" fill={p.glow} />
      <ellipse cx="58" cy="49" rx="4.5" ry="2.2" fill={p.glow} />
      <path d="M29 67 C40 74 60 74 71 67 L73 78 C61 85 39 85 27 78 Z" fill={p.light} opacity="0.85" />
      <path d="M79 100 L91 66 L94 68 L83 101 Z" fill={STEEL} />
      <path d="M74 97 L88 103" stroke={GOLD} strokeWidth="3.5" strokeLinecap="round" />
    </>
  ),
  mage: (p) => (
    <>
      <path d="M8 106 C10 82 28 72 50 72 C72 72 90 82 92 106 Z" fill={p.dark} />
      <path d="M84 106 L84 40" stroke="#7a5534" strokeWidth="4" strokeLinecap="round" />
      <circle cx="84" cy="36" r="6" fill={p.glow} />
      <circle cx="84" cy="36" r="10" fill={p.glow} opacity="0.25" />
      <ellipse cx="50" cy="57" rx="15" ry="16" fill={SKIN} />
      <path d="M34 58 C35 80 43 93 50 98 C57 93 65 80 66 58 C61 67 39 67 34 58 Z" fill="#ececec" />
      <path d="M41 69 C45 66 55 66 59 69" stroke="#c9c9c9" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      <circle cx="44" cy="55" r="2.2" fill={INK} />
      <circle cx="56" cy="55" r="2.2" fill={INK} />
      <ellipse cx="50" cy="42" rx="31" ry="6.5" fill={p.dark} />
      <path d="M27 42 C37 31 43 14 63 3 C59 16 64 30 73 42 Z" fill={p.base} />
      <polygon points={star(47, 30, 6)} fill="#ffe27a" />
    </>
  ),
  slime: (p) => (
    <>
      <path d="M12 90 C8 62 26 30 50 30 C74 30 92 62 88 90 C82 96 18 96 12 90 Z" fill={p.base} />
      <path d="M21 92 C20 101 29 102 29 93 Z M66 93 C66 103 75 103 74 92 Z" fill={p.base} />
      <path d="M50 30 C74 30 92 62 88 90 C84 93 70 95 60 95 C76 80 74 50 50 30 Z" fill={p.dark} opacity="0.3" />
      <ellipse cx="36" cy="46" rx="9" ry="5" fill="#fff" opacity="0.35" transform="rotate(-30 36 46)" />
      <circle cx="39" cy="62" r="7" fill="#fff" />
      <circle cx="61" cy="62" r="7" fill="#fff" />
      <circle cx="40" cy="63" r="3.5" fill={INK} />
      <circle cx="60" cy="63" r="3.5" fill={INK} />
      <path d="M41 77 Q50 84 59 77" stroke={p.dark} strokeWidth="3" fill="none" strokeLinecap="round" />
    </>
  ),
  horror: (p) => (
    <>
      {[
        'M24 104 C22 88 34 82 36 70',
        'M40 106 C40 92 44 84 44 74',
        'M60 106 C60 92 56 84 56 74',
        'M76 104 C78 88 66 82 64 70',
        'M12 80 C20 76 28 74 32 64',
        'M88 80 C80 76 72 74 68 64',
      ].map((d) => (
        <path key={d} d={d} stroke={p.dark} strokeWidth="9" fill="none" strokeLinecap="round" />
      ))}
      <ellipse cx="50" cy="50" rx="29" ry="27" fill={p.base} />
      <circle cx="31" cy="36" r="3" fill={p.light} opacity="0.6" />
      <circle cx="69" cy="64" r="2.5" fill={p.light} opacity="0.6" />
      <circle cx="71" cy="37" r="2" fill={p.light} opacity="0.6" />
      <ellipse cx="50" cy="50" rx="16" ry="12" fill={BONE} />
      <circle cx="50" cy="50" r="8" fill={p.glow} />
      <ellipse cx="50" cy="50" rx="2.4" ry="7" fill={INK} />
      <circle cx="46.5" cy="46.5" r="2" fill="#fff" />
      <path d="M33 47 C40 35 60 35 67 47" stroke={p.dark} strokeWidth="3" fill="none" strokeLinecap="round" />
    </>
  ),
  maw: (p) => (
    <>
      <path d="M27 36 C17 22 21 10 30 5 C29 16 33 24 38 31 Z" fill={BONE} />
      <path d="M73 36 C83 22 79 10 70 5 C71 16 67 24 62 31 Z" fill={BONE} />
      <circle cx="50" cy="57" r="35" fill={p.base} />
      <path d="M50 22 C70 22 85 38 85 57 C85 76 70 92 50 92 C66 84 74 70 74 57 C74 42 64 28 50 22 Z" fill={p.dark} opacity="0.3" />
      <path d="M23 58 C29 88 71 88 77 58 Z" fill="#2a0909" />
      <path d="M23 58 L29 67 L34 58 L39 68 L45 58 L50 69 L55 58 L61 68 L66 58 L71 67 L77 58 Z" fill={BONE} />
      <path d="M33 80 L37 73 L41 80.5 L45.5 74 L50 81.5 L54.5 74 L59 80.5 L63 73 L67 80 C60 85 40 85 33 80 Z" fill={BONE} />
      <ellipse cx="37" cy="42" rx="5.5" ry="4" fill={p.glow} />
      <ellipse cx="63" cy="42" rx="5.5" ry="4" fill={p.glow} />
      <circle cx="37" cy="42.5" r="1.8" fill={INK} />
      <circle cx="63" cy="42.5" r="1.8" fill={INK} />
      <path d="M29 35 L44 39 M71 35 L56 39" stroke={p.dark} strokeWidth="3.5" strokeLinecap="round" />
    </>
  ),
}

/** A character's or enemy's portrait, in a round frame, at whatever size its container gives it. */
export function Portrait({ look, hue }: { look: Look; hue: number }) {
  const id = useSvgId()
  const p = paint(hue)
  return (
    <svg className="portrait" viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <radialGradient id={`${id}-bg`} cx="50%" cy="38%" r="70%">
          <stop offset="0" stopColor={`hsl(${hue} 40% 34%)`} />
          <stop offset="1" stopColor={`hsl(${hue} 45% 9%)`} />
        </radialGradient>
        <clipPath id={`${id}-clip`}>
          <circle cx="50" cy="50" r="48" />
        </clipPath>
      </defs>
      <circle cx="50" cy="50" r="48" fill={`url(#${id}-bg)`} />
      <g clipPath={`url(#${id}-clip)`}>{FIGURES[look](p)}</g>
      <circle cx="50" cy="50" r="48" fill="none" stroke={p.light} strokeOpacity="0.55" strokeWidth="2.5" />
    </svg>
  )
}

/** The picture in a card's frame. */
export function CardArt({ type }: { type: CardType }) {
  const id = useSvgId()
  const [middle, edge] = type === 'attack' ? ['#f2a25f', '#4f1912'] : ['#91d2f2', '#102b41']
  return (
    <svg viewBox="0 0 100 64" aria-hidden="true">
      <defs>
        <radialGradient id={`${id}-sky`} cx="50%" cy="45%" r="70%">
          <stop offset="0" stopColor={middle} />
          <stop offset="1" stopColor={edge} />
        </radialGradient>
      </defs>
      <rect width="100" height="64" fill={`url(#${id}-sky)`} />
      {type === 'attack' ? (
        <>
          <path d="M14 54 C28 22 60 8 88 12" stroke="#fff" strokeOpacity="0.35" strokeWidth="5" fill="none" strokeLinecap="round" />
          <g transform="rotate(40 50 32)">
            <path d="M47 4 L50 -2 L53 4 L53 42 L47 42 Z" fill="#e8ecf1" />
            <path d="M50 -2 L53 4 L53 42 L50 42 Z" fill="#b9c0ca" />
            <rect x="37" y="42" width="26" height="5" rx="2.5" fill={GOLD} />
            <rect x="47.5" y="47" width="5" height="11" rx="1.5" fill="#5b3a1e" />
            <circle cx="50" cy="61" r="3.5" fill={GOLD} />
          </g>
        </>
      ) : (
        <>
          <path d="M50 6 L75 14 C75 37 67 50 50 58 C33 50 25 37 25 14 Z" fill="#c9d3dc" stroke="#6d7b88" strokeWidth="2.5" />
          <path d="M50 6 L75 14 C75 37 67 50 50 58 Z" fill="#9fb0bf" />
          <path d="M50 15 L50 49 M35 24 L65 24" stroke="#3b6f96" strokeWidth="5" strokeLinecap="round" />
        </>
      )}
    </svg>
  )
}

export function BlockIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2 L21 5 C21 13 18 18.5 12 22 C6 18.5 3 13 3 5 Z" fill="#7fb6e0" stroke="#e6f3ff" strokeWidth="1.5" />
    </svg>
  )
}

export function ManaOrb({ mana, max }: { mana: number; max: number }) {
  const id = useSvgId()
  return (
    <span className="mana" title="Mana" aria-label={`${mana} of ${max} mana`}>
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <defs>
          <radialGradient id={`${id}-orb`} cx="38%" cy="32%" r="70%">
            <stop offset="0" stopColor="#c8f0ff" />
            <stop offset="0.5" stopColor="#3a8de0" />
            <stop offset="1" stopColor="#123a70" />
          </radialGradient>
        </defs>
        <circle cx="24" cy="24" r="21" fill={`url(#${id}-orb)`} stroke="#d9f2ff" strokeWidth="2.5" />
        <path d="M24 8 C30 17 35 22 35 29 A11 11 0 0 1 13 29 C13 22 18 17 24 8 Z" fill="#fff" opacity="0.18" />
      </svg>
      <span>
        {mana}/{max}
      </span>
    </span>
  )
}

/** A speaker: sounding when on, crossed out when off. */
export function SpeakerIcon({ on }: { on: boolean }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3.5 9.5 H7.5 L12.5 5 V19 L7.5 14.5 H3.5 Z" fill="currentColor" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
      <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        {on ? (
          <>
            <path d="M15.5 9.2 C17 10.7 17 13.3 15.5 14.8" />
            <path d="M18.2 6.6 C21 9.6 21 14.4 18.2 17.4" />
          </>
        ) : (
          <path d="M16 9.5 L21 14.5 M21 9.5 L16 14.5" />
        )}
      </g>
    </svg>
  )
}

/** Two crossed swords over a card: the game's mark, and its favicon (public/favicon.svg). */
export function Logo() {
  return (
    <svg className="logo" viewBox="0 0 64 64" aria-hidden="true">
      <rect x="15" y="7" width="34" height="50" rx="5" fill="#3e1512" stroke="#e2b75a" strokeWidth="2.5" transform="rotate(-10 32 32)" />
      <g strokeLinecap="round">
        <path d="M20 44 L47 17" stroke="#e8ecf1" strokeWidth="4" />
        <path d="M44 44 L17 17" stroke="#e8ecf1" strokeWidth="4" />
        <path d="M15 39 L25 49 M49 39 L39 49" stroke="#e2b75a" strokeWidth="3.5" />
        <path d="M20 44 L13 51 M44 44 L51 51" stroke="#7a4b25" strokeWidth="3.5" />
      </g>
    </svg>
  )
}
