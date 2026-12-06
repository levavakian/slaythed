// Every picture in the game is drawn here, in code (human/design.md: no generated images).

import { useId, type ReactNode } from 'react'
import type { CardType } from '../game/library'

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
const SKIN_SHADE = '#cfa47e'
const TAN = '#d9a27a'
const TAN_SHADE = '#b98460'
const PALE = '#efd6c4'
const PALE_SHADE = '#d6b49e'
const INK = '#14121b'
const GOLD = '#d9ab4c'
const PINK = '#f29bb4'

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

/** Lines out from a middle, from r1 to r2 away, as one path. */
function rays(cx: number, cy: number, r1: number, r2: number, count: number): string {
  return Array.from({ length: count }, (_, i) => {
    const a = (Math.PI * 2 * i) / count
    const at = (r: number) => `${(cx + Math.cos(a) * r).toFixed(1)} ${(cy + Math.sin(a) * r).toFixed(1)}`
    return `M${at(r1)} L${at(r2)}`
  }).join(' ')
}

/** An arrowhead's points, its tip at x, y, pointing at angle (degrees, clockwise from the right). */
function arrowHead(x: number, y: number, angle: number, size: number): string {
  const a = (angle * Math.PI) / 180
  const [dx, dy] = [Math.cos(a), Math.sin(a)]
  const back = { x: x - dx * size, y: y - dy * size }
  const side = size * 0.62
  return [
    [x, y],
    [back.x - dy * side, back.y + dx * side],
    [back.x + dy * side, back.y - dx * side],
  ]
    .map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`)
    .join(' ')
}

/** Portraits, on a 100 × 100 canvas clipped to a circle, by the look a fighter has (content.ts). */
const FIGURES: Record<string, (p: Paint) => ReactNode> = {
  // Based Sauren Lanchez, before an e/acc galaxy brain, with Anonymouse on her shoulder.
  sauren: (p) => (
    <>
      {[
        [14, 22, 1.2],
        [24, 9, 0.9],
        [80, 12, 1.3],
        [88, 32, 0.9],
        [9, 44, 1],
        [91, 52, 1.2],
        [69, 5, 0.8],
        [33, 4, 1],
      ].map(([x, y, r]) => (
        <circle key={`${x},${y}`} cx={x} cy={y} r={r} fill="#fff" opacity="0.85" />
      ))}
      <path d={rays(50, 28, 24, 62, 14)} stroke={p.glow} strokeWidth="1.5" opacity="0.4" />
      <ellipse cx="50" cy="28" rx="31" ry="21" fill={p.glow} opacity="0.28" />
      <path d="M27 30 C25 19 34 12 43 14 C47 9 56 9 59 13 C68 11 76 18 73 28 C77 36 70 44 61 42 C57 46 45 46 41 42 C31 44 23 38 27 30 Z" fill="#d4f0ff" opacity="0.92" />
      <path
        d="M35 22 C38 18 42 23 46 19 M52 17 C55 22 59 16 64 21 M31 32 C37 28 42 34 48 30 C53 34 58 28 67 32 M50 13 C49 22 52 26 50 34"
        stroke="#71bdf7"
        strokeWidth="1.4"
        fill="none"
        strokeLinecap="round"
      />
      <path d="M27 58 C21 40 34 31 50 31 C66 31 79 40 73 58 C77 72 80 88 77 100 L23 100 C20 88 23 72 27 58 Z" fill="#3b2216" />
      <path d="M10 106 C12 88 28 80 50 80 C72 80 88 88 90 106 Z" fill="#170f1d" />
      <path d="M41 80 L50 95 L59 80 Z" fill={TAN} />
      <path d="M44.5 66 L44.5 82 L55.5 82 L55.5 66 Z" fill={TAN_SHADE} />
      <ellipse cx="50" cy="55" rx="13.5" ry="16" fill={TAN} />
      <path d="M36 55 C33 38 44 32 55 33 C65 34 68 44 65 54 C62 45 55 41 47 42 C42 44 38 48 36 55 Z" fill="#4b2c1c" />
      <path d="M41.5 51 Q45 48.6 48 50.4 M52 50.4 Q55 48.6 58.5 51" stroke="#22150f" strokeWidth="1.5" fill="none" strokeLinecap="round" />
      <path d="M41.8 55 Q45 52.6 48 55 Q45 56.8 41.8 55 Z M52 55 Q55 52.6 58.2 55 Q55 56.8 52 55 Z" fill="#1d1410" />
      <path d="M50 56 L48.8 61.4 Q50 62.4 51.6 61.6" stroke="#a8714f" strokeWidth="1.1" fill="none" strokeLinecap="round" />
      <path d="M45.2 65 Q50 62.6 54.8 65 Q50 68.6 45.2 65 Z" fill="#c4283b" />
      <circle cx="36.6" cy="60" r="1.4" fill={GOLD} />
      <circle cx="63.4" cy="60" r="1.4" fill={GOLD} />
      <g transform="translate(70 73)">
        <path d="M-8 9 C-15 11 -16 4 -11 2" stroke={STEEL_DARK} strokeWidth="1.6" fill="none" strokeLinecap="round" />
        <ellipse cx="0" cy="8" rx="9" ry="6" fill={STEEL} />
        <circle cx="-3" cy="0.5" r="4.2" fill={STEEL_DARK} />
        <circle cx="-3" cy="0.5" r="2.2" fill={PINK} />
        <ellipse cx="5.5" cy="5" rx="6" ry="4.8" fill={STEEL} />
        <circle cx="7" cy="4" r="1.3" fill="#ff4a4a" />
        <circle cx="11.4" cy="6" r="1" fill={INK} />
      </g>
    </>
  ),
  // Anonymouse: a robot mouse in an anonymous mask's moustache.
  mouse: (p) => (
    <>
      <circle cx="27" cy="32" r="16" fill={STEEL_DARK} />
      <circle cx="27" cy="32" r="9.5" fill={p.base} />
      <circle cx="73" cy="32" r="16" fill={STEEL_DARK} />
      <circle cx="73" cy="32" r="9.5" fill={p.base} />
      <path d="M50 27 V14" stroke={STEEL_DARK} strokeWidth="2" />
      <circle cx="50" cy="12" r="3" fill={p.glow} />
      <path d="M24 56 C24 38 36 28 50 28 C64 28 76 38 76 56 C76 72 64 84 50 94 C36 84 24 72 24 56 Z" fill={STEEL} />
      <path d="M50 28 C64 28 76 38 76 56 C76 72 64 84 50 94 Z" fill={STEEL_DARK} opacity="0.35" />
      <path d="M28 42 C40 38 60 38 72 42" stroke={STEEL_DARK} strokeWidth="1" fill="none" opacity="0.7" />
      <rect x="34" y="46" width="12" height="7" rx="3.5" fill={INK} />
      <rect x="54" y="46" width="12" height="7" rx="3.5" fill={INK} />
      <rect x="36.5" y="48" width="7" height="3" rx="1.5" fill="#ff4a4a" />
      <rect x="56.5" y="48" width="7" height="3" rx="1.5" fill="#ff4a4a" />
      <path d="M36 67 L17 63 M36 70 L17 71 M64 67 L83 63 M64 70 L83 71" stroke={INK} strokeWidth="1" opacity="0.7" />
      <circle cx="50" cy="65" r="3" fill={PINK} />
      <path d="M37 74 C41 68 47 70 50 72 C53 70 59 68 63 74 C59 72 54 73.5 50 74.5 C46 73.5 41 72 37 74 Z" fill={INK} />
      <path d="M48.5 79 L50 88 L51.5 79 Z" fill={INK} />
    </>
  ),
  // Kelvin Bardo: balding, nerdy, his VR visor on.
  kelvin: (p) => (
    <>
      <path d="M14 14 V22 M14 28 V31 M22 6 V12 M22 18 V30 M80 10 V20 M87 22 V34 M80 26 V29 M12 40 V50 M88 42 V48" stroke={p.glow} strokeWidth="2" strokeLinecap="round" opacity="0.3" />
      <path d="M8 106 C10 84 28 74 50 74 C72 74 90 84 92 106 Z" fill={p.dark} />
      <path d="M30 78 C36 86 64 86 70 78" stroke={p.base} strokeWidth="5" fill="none" />
      <path d="M41 83 L40 91 M59 83 L60 91" stroke="#ddd" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M45 98 L41 94.5 L45 91 M55 91 L59 94.5 L55 98 M51.5 90 L48.5 99" stroke={p.glow} strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M45 68 L45 80 L55 80 L55 68 Z" fill={SKIN_SHADE} />
      <ellipse cx="31.5" cy="51" rx="3.2" ry="5" fill={SKIN} />
      <ellipse cx="68.5" cy="51" rx="3.2" ry="5" fill={SKIN} />
      <ellipse cx="50" cy="48" rx="18.5" ry="23" fill={SKIN} />
      <path d="M31.6 38 C30.5 48 31.5 56 34.5 61 L35.5 42 Z M68.4 38 C69.5 48 68.5 56 65.5 61 L64.5 42 Z" fill="#6b4a2e" />
      <ellipse cx="45" cy="31" rx="7" ry="3.4" fill="#fff" opacity="0.35" />
      <path d="M30 45 L25 43 M70 45 L75 43" stroke="#1c2330" strokeWidth="3" />
      <rect x="29" y="38" width="42" height="15" rx="6" fill="#1c2330" />
      <rect x="32.5" y="42" width="35" height="6" rx="3" fill={p.glow} opacity="0.95" />
      <rect x="34" y="42.6" width="20" height="1.6" rx="0.8" fill="#fff" opacity="0.55" />
      <path d="M34 56 C35 68 43 72 50 72 C57 72 65 68 66 56 C62 63 56 65 50 65 C44 65 38 63 34 56 Z" fill="#6b4a2e" opacity="0.35" />
      <path d="M45 62 Q50 64.5 55 62" stroke="#6a3c28" strokeWidth="1.5" fill="none" strokeLinecap="round" />
    </>
  ),
  // Levitica Bones: overalls, a bandana, goggles, and grease on her cheek.
  levitica: (p) => (
    <>
      <circle cx="83" cy="20" r="14" fill="none" stroke={p.light} strokeWidth="5" strokeDasharray="5 4" opacity="0.3" />
      <circle cx="83" cy="20" r="6.5" fill="none" stroke={p.light} strokeWidth="3" opacity="0.3" />
      <path d="M6 106 C8 86 26 76 50 76 C74 76 92 86 94 106 Z" fill="#e7ddc8" />
      <path d="M33 106 L35 86 L65 86 L67 106 Z" fill="#3f6c9e" />
      <path d="M36 87 L30 77 M64 87 L70 77" stroke="#3f6c9e" strokeWidth="5" strokeLinecap="round" />
      <circle cx="37" cy="88.5" r="1.9" fill={GOLD} />
      <circle cx="63" cy="88.5" r="1.9" fill={GOLD} />
      <rect x="43" y="92" width="14" height="9" rx="1.5" fill="none" stroke="#2c5180" strokeWidth="1.5" />
      <path d="M44.5 70 L44.5 80 L55.5 80 L55.5 70 Z" fill={SKIN_SHADE} />
      <circle cx="50" cy="42" r="22" fill="#6a3a22" />
      <circle cx="31.5" cy="52" r="6.5" fill="#6a3a22" />
      <circle cx="68.5" cy="52" r="6.5" fill="#6a3a22" />
      <ellipse cx="50" cy="55" rx="17.5" ry="17" fill={SKIN} />
      <circle cx="40" cy="61" r="4" fill="#e59a86" opacity="0.5" />
      <circle cx="60" cy="61" r="4" fill="#e59a86" opacity="0.5" />
      <ellipse cx="61" cy="64.5" rx="4.6" ry="1.8" fill="#3a2e28" opacity="0.5" transform="rotate(-14 61 64.5)" />
      <path d="M40.5 50.5 L46.5 49.6 M53.5 49.6 L59.5 50.5" stroke="#4a2a18" strokeWidth="2" strokeLinecap="round" />
      <circle cx="44" cy="55" r="1.9" fill={INK} />
      <circle cx="56" cy="55" r="1.9" fill={INK} />
      <path d="M38.5 58.5 h0.8 M41 59.4 h0.8 M58.2 59.4 h0.8 M60.8 58.5 h0.8" stroke="#a06040" strokeWidth="1.1" strokeLinecap="round" />
      <path d="M44.5 65.5 Q50 68.5 55.5 65" stroke="#7a3a2a" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <path d="M32 45 C33 28 67 28 68 45 C60 40 40 40 32 45 Z" fill="#c8312b" />
      <path d="M63 31 L71 24 L70 33 Z" fill="#c8312b" />
      <circle cx="40" cy="35" r="1" fill="#fff" />
      <circle cx="49" cy="32" r="1" fill="#fff" />
      <circle cx="58" cy="34" r="1" fill="#fff" />
      <rect x="34" y="38.5" width="32" height="3.2" fill="#3b2d24" />
      <circle cx="43" cy="40" r="5" fill="#9fc7d8" stroke="#3b2d24" strokeWidth="2" />
      <circle cx="57" cy="40" r="5" fill="#9fc7d8" stroke="#3b2d24" strokeWidth="2" />
      <path d="M41 38 L43.5 37" stroke="#fff" strokeWidth="1" opacity="0.8" />
    </>
  ),
  // Bodymod: a mohawk, a steel jaw and shoulder, implants, and a red lens for an eye.
  bodymod: (p) => (
    <>
      <path d="M2 106 C4 82 22 72 50 72 C78 72 96 82 98 106 Z" fill={PALE} />
      <path d="M10 94 C16 87 23 87 27 91 M14 102 C20 96 27 98 29 102" stroke="#3a3346" strokeWidth="2.5" fill="none" />
      <path d="M64 75 C80 75 94 86 96 106 L62 106 Z" fill={STEEL} />
      <path d="M68 84 L90 92 M66 95 L93 101" stroke={STEEL_DARK} strokeWidth="2" />
      <circle cx="72" cy="80" r="1.3" fill={STEEL_DARK} />
      <circle cx="84" cy="85" r="1.3" fill={STEEL_DARK} />
      <path d="M42 64 L42 78 L58 78 L58 64 Z" fill={PALE_SHADE} />
      <path d="M45 70 V76 M46.6 70 V76 M49.4 70 V76 M50.6 70 V76 M53.4 70 V76 M55 70 V76" stroke="#3a3346" strokeWidth="0.9" />
      <path d="M41 32 L37 8 L46 21 L48 3 L53 20 L59 5 L58 23 L65 12 L60 33 Z" fill={p.base} />
      <path d="M34 50 C34 32 41 24 50 24 C59 24 66 32 66 50 C66 64 59 72 50 72 C41 72 34 64 34 50 Z" fill={PALE} />
      <circle cx="42" cy="34" r="2.2" fill={PALE_SHADE} />
      <circle cx="50" cy="32" r="2.2" fill={PALE_SHADE} />
      <circle cx="58" cy="34" r="2.2" fill={PALE_SHADE} />
      <path d="M34.2 53 C34.6 62 38.5 68.5 45 72 L46.5 61 L36 53 Z" fill={STEEL} />
      <circle cx="39.5" cy="60" r="1" fill={STEEL_DARK} />
      <circle cx="43.5" cy="66" r="1" fill={STEEL_DARK} />
      <path d="M37.5 44.5 L46 47 M54 47 L62.5 44.5" stroke="#2a2030" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="42" cy="51" r="4.3" fill={INK} />
      <circle cx="42" cy="51" r="2.5" fill={p.glow} />
      <circle cx="41.2" cy="50.2" r="0.8" fill="#fff" />
      <ellipse cx="58" cy="51" rx="3" ry="2" fill={INK} />
      <path d="M50 53 L48.5 59 L52 59" stroke={PALE_SHADE} strokeWidth="1.3" fill="none" strokeLinecap="round" />
      <circle cx="52.4" cy="60" r="1.5" fill="none" stroke={GOLD} strokeWidth="1" />
      <path d="M44 64.5 L56 64.5 L55 68 L45 68 Z" fill="#f4f1ea" stroke="#2a2030" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M47 64.5 V68 M50 64.5 V68 M53 64.5 V68" stroke="#2a2030" strokeWidth="0.8" />
    </>
  ),
  // Seeber: a hoodie with a terminal for a face.
  seeber: (p) => (
    <>
      <path d="M8 106 C10 82 28 72 50 72 C72 72 90 82 92 106 Z" fill={p.dark} />
      <path d="M20 80 C16 44 30 20 50 18 C70 20 84 44 80 80 C70 72 30 72 20 80 Z" fill={p.base} />
      <path d="M26 76 C24 48 34 30 50 28 C66 30 76 48 74 76 Z" fill={INK} opacity="0.55" />
      <path d="M40 68 C38 76 44 80 42 92 M50 68 V94 M60 68 C62 76 56 80 58 92" stroke="#15181e" strokeWidth="2.5" fill="none" />
      <rect x="28" y="33" width="44" height="35" rx="5" fill="#2a2f38" />
      <rect x="32" y="37" width="36" height="26" rx="3" fill="#061420" />
      <path d="M33 41 H67 M33 45 H67 M33 49 H67 M33 53 H67 M33 57 H67" stroke="#fff" strokeOpacity="0.06" />
      <path d="M38 44.5 L44.5 49 L38 53.5" stroke={p.glow} strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="47" y="51.5" width="10" height="2.6" rx="1" fill={p.glow} />
      <circle cx="66" cy="65.5" r="1.1" fill="#6fd08c" />
      <circle cx="62" cy="65.5" r="1.1" fill="#ff8a3a" />
    </>
  ),
  // Sewer Christian: in a gas mask, in a sewer, with a launcher and a cross.
  sewer: (p) => (
    <>
      <circle cx="50" cy="58" r="44" fill="none" stroke="#353527" strokeWidth="10" />
      <circle cx="50" cy="58" r="44" fill="none" stroke="#585841" strokeWidth="8" strokeDasharray="8 2" />
      <path d="M21 31 C20 37 25 37 24 32 Z M80 35 C79 42 84 42 83 36 Z" fill={p.light} opacity="0.7" />
      <rect x="58" y="62" width="42" height="9" rx="3" fill="#4c5240" transform="rotate(-30 79 66)" />
      <path d="M10 106 C12 84 28 72 50 72 C72 72 88 84 90 106 Z" fill="#2c2b22" />
      <path d="M24 78 C20 44 32 22 50 20 C68 22 80 44 76 78 C68 70 32 70 24 78 Z" fill="#4a4836" />
      <path d="M34 46 C34 34 42 30 50 30 C58 30 66 34 66 46 C66 58 59 66 50 68 C41 66 34 58 34 46 Z" fill="#3a3e38" />
      <circle cx="42.5" cy="44" r="6" fill="#1b1f1a" />
      <circle cx="57.5" cy="44" r="6" fill="#1b1f1a" />
      <circle cx="42.5" cy="44" r="4.2" fill={p.glow} opacity="0.85" />
      <circle cx="57.5" cy="44" r="4.2" fill={p.glow} opacity="0.85" />
      <rect x="44" y="55" width="12" height="13" rx="3.5" fill={STEEL_DARK} />
      <path d="M46.5 58.5 H53.5 M46.5 61.5 H53.5 M46.5 64.5 H53.5" stroke="#4c5058" strokeWidth="1.2" />
      <path d="M50 76 V95 M43.5 81.5 H56.5" stroke={GOLD} strokeWidth="3.4" strokeLinecap="round" />
      <path d="M8 99 C30 93 70 93 92 99 L92 106 L8 106 Z" fill={p.base} opacity="0.65" />
    </>
  ),
  // VC: slicked hair, sunglasses, an AirPod, a fleece vest, and a chart going up.
  vc: (p) => (
    <>
      <path d="M6 74 L24 64 L36 68 L54 46 L66 52 L86 28" stroke={p.glow} strokeWidth="3" fill="none" strokeLinejoin="round" strokeLinecap="round" opacity="0.45" />
      <polygon points={arrowHead(90, 23, -50, 9)} fill={p.glow} opacity="0.45" />
      <path d="M8 106 C10 84 28 74 50 74 C72 74 90 84 92 106 Z" fill="#a8c6e6" />
      <path d="M43 75 L50 86 L57 75 Z" fill="#d2e2f4" />
      <path d="M8 106 C10 86 24 77 37 75 L44 106 Z M92 106 C90 86 76 77 63 75 L56 106 Z" fill="#5c636f" />
      <rect x="66" y="88" width="9" height="5" rx="1" fill="#d8dde4" opacity="0.8" />
      <path d="M45 66 L45 78 L55 78 L55 66 Z" fill={SKIN_SHADE} />
      <ellipse cx="50" cy="49" rx="16" ry="19.5" fill={SKIN} />
      <path d="M34 47 C31 30 41 23 51 23 C62 23 69 30 66 45 C63 35 56 31 46 32 C41 34 36 39 34 47 Z" fill="#c9a04a" />
      <path d="M42 29.5 C48 26.5 56 26.5 62 31 M39 34 C46 30.5 56 30.5 63.5 35" stroke="#a78232" strokeWidth="1" fill="none" />
      <rect x="37" y="44" width="11.5" height="7.5" rx="3" fill={INK} />
      <rect x="51.5" y="44" width="11.5" height="7.5" rx="3" fill={INK} />
      <path d="M48.5 46.5 H51.5" stroke={INK} strokeWidth="1.5" />
      <path d="M39 45.6 L43.5 45.6 M53.5 45.6 L58 45.6" stroke="#fff" strokeWidth="1" opacity="0.55" />
      <path d="M33.4 50 C31.6 50 31.6 55 33.4 55 L34 59" stroke="#f6f6f6" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <path d="M44 60 Q51 64 57.5 58" stroke="#7a3a2a" strokeWidth="1.7" fill="none" strokeLinecap="round" />
    </>
  ),
}

/** Someone with no portrait of their own: a head and shoulders. */
function figureless(p: Paint) {
  return (
    <>
      <path d="M10 106 C12 84 28 74 50 74 C72 74 88 84 90 106 Z" fill={p.base} />
      <circle cx="50" cy="48" r="19" fill={p.light} />
    </>
  )
}

/** A character's or enemy's portrait, in a round frame, at whatever size its container gives it. */
export function Portrait({ look, hue }: { look: string; hue: number }) {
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
      <g clipPath={`url(#${id}-clip)`}>{(FIGURES[look] ?? figureless)(p)}</g>
      <circle cx="50" cy="50" r="48" fill="none" stroke={p.light} strokeOpacity="0.55" strokeWidth="2.5" />
    </svg>
  )
}

/** The background behind a card's picture, by its type. */
const CARD_SKY: Record<CardType, [string, string]> = {
  attack: ['#f2a25f', '#4f1912'],
  skill: ['#91d2f2', '#102b41'],
  power: ['#d9b0ff', '#2a123f'],
}

/** Cards' pictures, on a 100 × 64 canvas, by the art a card names (content.ts), or by its type. */
const ART: Record<string, ReactNode> = {
  attack: (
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
  ),
  skill: (
    <>
      <path d="M50 6 L75 14 C75 37 67 50 50 58 C33 50 25 37 25 14 Z" fill="#c9d3dc" stroke="#6d7b88" strokeWidth="2.5" />
      <path d="M50 6 L75 14 C75 37 67 50 50 58 Z" fill="#9fb0bf" />
      <path d="M50 15 L50 49 M35 24 L65 24" stroke="#3b6f96" strokeWidth="5" strokeLinecap="round" />
    </>
  ),
  power: (
    <>
      <path d={rays(50, 32, 18, 34, 12)} stroke="#fff3c4" strokeWidth="2" opacity="0.5" strokeLinecap="round" />
      <polygon points={star(50, 32, 17)} fill="#ffe38a" stroke="#b9822a" strokeWidth="1.5" strokeLinejoin="round" />
      <circle cx="50" cy="33" r="4.5" fill="#fff" opacity="0.8" />
    </>
  ),
  // Bailey: Anonymouse, lunging.
  mouse: (
    <>
      <path d="M10 30 H28 M6 38 H26 M12 46 H28" stroke="#fff" strokeOpacity="0.55" strokeWidth="3" strokeLinecap="round" />
      <path d="M38 44 C28 52 20 44 26 38" stroke={STEEL_DARK} strokeWidth="2.5" fill="none" strokeLinecap="round" />
      <ellipse cx="54" cy="40" rx="18" ry="12" fill={STEEL} />
      <path d="M54 28 C66 28 72 34 72 40 C72 46 66 52 54 52 Z" fill={STEEL_DARK} opacity="0.3" />
      <circle cx="61" cy="25" r="7" fill={STEEL_DARK} />
      <circle cx="61" cy="25" r="3.8" fill={PINK} />
      <path d="M62 31 C72 29 84 35 88 42 C82 46 70 48 63 45 Z" fill={STEEL} />
      <circle cx="73" cy="36" r="2.3" fill="#ff4a4a" />
      <circle cx="88" cy="42" r="1.8" fill={INK} />
      <circle cx="46" cy="53" r="3.6" fill={INK} />
      <circle cx="62" cy="53" r="3.6" fill={INK} />
    </>
  ),
  // Motte: a keep on its mound.
  tower: (
    <>
      <path d="M2 64 C18 40 82 40 98 64 Z" fill="#4f7a3a" />
      <path d="M6 64 C20 46 46 43 66 46 C40 47 22 53 14 64 Z" fill="#6f9a4a" opacity="0.6" />
      <rect x="40" y="18" width="20" height="30" fill="#d6cbb0" />
      <rect x="37" y="12" width="26" height="8" fill="#c4b898" />
      <path d="M37 7 h5 v5 h-5 Z M47.5 7 h5 v5 h-5 Z M58 7 h5 v5 h-5 Z" fill="#c4b898" />
      <rect x="47" y="35" width="6" height="13" rx="3" fill="#4a3a2a" />
      <rect x="44" y="23" width="3" height="6" rx="1" fill="#4a3a2a" />
      <path d="M61 7 V-1 L71 1.5 L61 4" fill="#c0392b" stroke="#6b5a40" strokeWidth="1" />
    </>
  ),
  // Replyguy: "well, actually".
  reply: (
    <>
      <path d="M20 10 H80 A7 7 0 0 1 87 17 V39 A7 7 0 0 1 80 46 H46 L32 57 L34 46 H20 A7 7 0 0 1 13 39 V17 A7 7 0 0 1 20 10 Z" fill="#f4f1ea" />
      <circle cx="36" cy="28" r="4" fill="#3a4a5a" />
      <circle cx="50" cy="28" r="4" fill="#3a4a5a" />
      <circle cx="64" cy="28" r="4" fill="#3a4a5a" />
    </>
  ),
  // Shitpost.
  post: (
    <>
      <rect x="34" y="4" width="32" height="56" rx="6" fill="#1d1d24" />
      <rect x="37.5" y="10" width="25" height="44" rx="2" fill="#e8edf2" />
      <path d="M38 16 H62" stroke="#c7d0da" strokeWidth="2" />
      <path d="M41 47 C41 40.5 59 40.5 59 47 Z" fill="#6e4322" />
      <path d="M43 42 C43 36.5 57 36.5 57 42 Z" fill="#7e5028" />
      <path d="M46 37.5 C46 32.5 54 32.5 54 37.5 Z" fill="#8f5f31" />
      <path d="M50 33 C49 29.5 53 28.5 52 25.5" stroke="#8f5f31" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      <circle cx="47" cy="43" r="1.4" fill="#fff" />
      <circle cx="53" cy="43" r="1.4" fill="#fff" />
    </>
  ),
  // Ragebait: an angry face on a hook.
  rage: (
    <>
      <path d="M58 -1 V14" stroke="#e8e8e8" strokeWidth="1.2" />
      <circle cx="58" cy="16.5" r="2.6" fill="none" stroke={STEEL} strokeWidth="2" />
      <path d="M58 19 V42 C58 55 38 55 38 43 L43 46" stroke={STEEL} strokeWidth="3.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="46" cy="38" r="10" fill="#e0412e" />
      <path d="M40.5 34 L44.5 36 M51.5 34 L47.5 36" stroke={INK} strokeWidth="2" strokeLinecap="round" />
      <path d="M42 43 Q46 39.5 50 43" stroke={INK} strokeWidth="2" fill="none" strokeLinecap="round" />
    </>
  ),
  // Craft: a quill at work.
  craft: (
    <>
      <path d="M22 12 H66 L74 20 V58 H22 Z" fill="#efe3c4" />
      <path d="M66 12 V20 H74 Z" fill="#d8c8a0" />
      <path d="M29 26 H64 M29 34 H60 M29 42 H50" stroke="#9a8a6a" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M54 52 C62 36 74 20 90 8 C88 24 76 40 60 52 Z" fill="#fdfdfd" stroke="#b0b0b0" strokeWidth="1" />
      <path d="M56 50 C66 38 76 24 88 11" stroke="#b0b0b0" strokeWidth="1" fill="none" />
      <path d="M54 52 L51 59 L58 54 Z" fill={INK} />
    </>
  ),
  // Tweet.
  bird: (
    <>
      <path d="M30 40 L13 31 L20 45 Z" fill="#2f86cf" />
      <ellipse cx="46" cy="38" rx="18" ry="13" fill="#4aa8f0" />
      <circle cx="62" cy="27" r="9.5" fill="#4aa8f0" />
      <path d="M70 24.5 L82 27 L70 30.5 Z" fill="#f2b33d" />
      <circle cx="64.5" cy="25" r="1.9" fill={INK} />
      <path d="M34 34 C42 24 56 28 54 40 C48 36 40 37 34 34 Z" fill="#2f86cf" />
      <path d="M44 51 L42 58 M50 51 L50 58" stroke="#f2b33d" strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  // Bad Faith Dialog: two sides, and lightning between.
  debate: (
    <>
      <path d="M8 8 H40 A5 5 0 0 1 45 13 V30 A5 5 0 0 1 40 35 H22 L14 43 L15 35 H8 A5 5 0 0 1 3 30 V13 A5 5 0 0 1 8 8 Z" fill="#f4f1ea" />
      <path d="M92 26 H60 A5 5 0 0 0 55 31 V48 A5 5 0 0 0 60 53 H78 L86 61 L85 53 H92 A5 5 0 0 0 97 48 V31 A5 5 0 0 0 92 26 Z" fill="#f6c9bd" />
      <path d="M14 18 H34 M14 25 H28" stroke="#8a8a8a" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M66 36 H86 M66 43 H80" stroke="#a56a5a" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M52 4 L42 28 H51 L44 52 L62 22 H52 L58 4 Z" fill="#ffd84a" stroke="#a5781a" strokeWidth="1" strokeLinejoin="round" />
    </>
  ),
  // Honeypot.
  jar: (
    <>
      <path d="M62 22 L80 4" stroke="#8a5a2a" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M30 26 C22 36 24 54 36 60 H64 C76 54 78 36 70 26 Z" fill="#cf8a26" />
      <path d="M62 26 C72 34 72 52 64 60 C72 54 76 38 70 26 Z" fill="#a8681a" />
      <rect x="28" y="20" width="44" height="8" rx="4" fill="#b5711b" />
      <path d="M32 27 C32 36 37 37 37 30 C38 40 44 40 44 30 C46 34 50 34 50 27 Z" fill="#f6c443" />
      <rect x="40" y="39" width="20" height="11" rx="2" fill="#f3e2b0" />
    </>
  ),
  // Packet Redirect: a packet, its path forked.
  redirect: (
    <>
      <rect x="6" y="23" width="18" height="18" rx="2.5" fill="#e9c46a" stroke="#8a6a2a" strokeWidth="1.5" />
      <path d="M6 32 H24 M15 23 V41" stroke="#8a6a2a" strokeWidth="1.2" />
      <path d="M27 32 H46 C56 32 60 30 67 18" stroke="#fff" strokeWidth="4" fill="none" strokeLinecap="round" />
      <path d="M46 32 C56 32 60 34 67 46" stroke="#fff" strokeWidth="4" fill="none" strokeLinecap="round" />
      <polygon points={arrowHead(73, 8, -60, 10)} fill="#fff" />
      <polygon points={arrowHead(73, 56, 60, 10)} fill="#fff" />
    </>
  ),
  // Load Balancer.
  balance: (
    <>
      <path d="M50 10 V54 M36 57 H64" stroke={GOLD} strokeWidth="3.5" strokeLinecap="round" />
      <path d="M20 17 H80" stroke={GOLD} strokeWidth="3" strokeLinecap="round" />
      <circle cx="50" cy="10" r="3.5" fill={GOLD} />
      <path d="M20 17 L12 38 M20 17 L28 38 M80 17 L72 38 M80 17 L88 38" stroke="#efe0b8" strokeWidth="1.2" />
      <path d="M9 38 H31 C29 45 11 45 9 38 Z M69 38 H91 C89 45 71 45 69 38 Z" fill={GOLD} />
    </>
  ),
  // Query: a spool of Thread, and a needle.
  thread: (
    <>
      <rect x="30" y="19" width="24" height="26" fill="#6fd08c" />
      <path d="M30 23 L54 27 M30 29 L54 33 M30 35 L54 39 M30 41 L54 45" stroke="#3f9a5a" strokeWidth="1.5" />
      <rect x="26" y="12" width="32" height="7" rx="2" fill="#b8865a" />
      <rect x="26" y="45" width="32" height="7" rx="2" fill="#b8865a" />
      <path d="M54 32 C68 30 66 52 80 46" stroke="#6fd08c" strokeWidth="2" fill="none" />
      <path d="M78 52 L92 34" stroke={STEEL} strokeWidth="2.5" strokeLinecap="round" />
    </>
  ),
  // System Collapse: a server cracking.
  collapse: (
    <>
      <rect x="34" y="8" width="32" height="50" rx="2" fill="#2a2f38" stroke="#59606c" strokeWidth="1.5" />
      <path d="M37 18 H63 M37 28 H63 M37 38 H63 M37 48 H63" stroke="#59606c" strokeWidth="1.2" />
      <circle cx="40" cy="13" r="1.4" fill="#ff5a4a" />
      <circle cx="40" cy="23" r="1.4" fill="#ff5a4a" />
      <circle cx="40" cy="33" r="1.4" fill="#6fd08c" />
      <circle cx="40" cy="43" r="1.4" fill="#ff5a4a" />
      <path d="M53 8 L47 22 L56 30 L48 42 L53 58" stroke="#ffb14a" strokeWidth="2.6" fill="none" strokeLinejoin="round" />
      <rect x="15" y="44" width="10" height="8" fill="#59606c" transform="rotate(-20 20 48)" />
      <rect x="75" y="34" width="9" height="7" fill="#59606c" transform="rotate(25 79 38)" />
      <rect x="22" y="20" width="6" height="5" fill="#59606c" transform="rotate(35 25 22)" />
    </>
  ),
  // Trojan: the horse.
  horse: (
    <>
      <rect x="18" y="52" width="60" height="5" rx="1.5" fill="#5a3a1c" />
      <circle cx="27" cy="58" r="4.5" fill="#3a2410" />
      <circle cx="69" cy="58" r="4.5" fill="#3a2410" />
      <path d="M30 42 V52 M38 42 V52 M57 42 V52 M65 42 V52" stroke="#8a5a2c" strokeWidth="4.5" />
      <path d="M24 31 C18 33 16 39 18 45" stroke="#5a3a1c" strokeWidth="3" fill="none" strokeLinecap="round" />
      <rect x="22" y="26" width="50" height="18" rx="6" fill="#a46e38" />
      <path d="M60 30 L67 10 C71 5 80 7 85 12 L83 20 L74 20 L70 34 Z" fill="#a46e38" />
      <path d="M67 10 C63 15 61 21 61 27" stroke="#5a3a1c" strokeWidth="3" fill="none" />
      <circle cx="76.5" cy="13.5" r="1.5" fill="#2a1a0a" />
      <path d="M26 33 H68" stroke="#8a5a2c" strokeWidth="1" />
      <rect x="38" y="31" width="12" height="9" rx="1" fill="none" stroke="#5a3a1c" strokeWidth="1.5" />
    </>
  ),
  // Short: a spark across bare wires.
  spark: (
    <>
      <path d="M2 44 C18 44 28 38 38 35" stroke="#d94a3a" strokeWidth="4.5" fill="none" strokeLinecap="round" />
      <path d="M98 22 C82 22 72 28 62 30" stroke="#3a6ad9" strokeWidth="4.5" fill="none" strokeLinecap="round" />
      <path d="M38 35 L44 33.5 M62 30 L56 31.5" stroke="#d9a04a" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M50 12 L48 5 M66 18 L71 13 M34 46 L29 51 M64 46 L70 51 M36 18 L31 13" stroke="#fff6b0" strokeWidth="2" strokeLinecap="round" />
      <polygon points={star(50, 32, 13)} fill="#fff6b0" />
      <polygon points={star(50, 32, 6.5)} fill="#fff" />
    </>
  ),
  // Pray to Jesus.
  cross: (
    <>
      <path d={rays(50, 26, 14, 44, 16)} stroke="#fff6d0" strokeWidth="1.6" opacity="0.55" />
      <path d="M46 6 H54 V18 H66 V26 H54 V58 H46 V26 H34 V18 H46 Z" fill="#f6e3a1" stroke="#b9822a" strokeWidth="1.5" strokeLinejoin="round" />
    </>
  ),
  // Load Grapple.
  hook: (
    <>
      <path d="M50 1 C44 7 56 11 50 17" stroke="#c9a46a" strokeWidth="2.5" fill="none" />
      <circle cx="50" cy="20.5" r="3.2" fill="none" stroke={STEEL} strokeWidth="2.2" />
      <path d="M50 24 V50" stroke={STEEL} strokeWidth="4" />
      <path d="M50 50 C36 52 28 44 28 34 M50 50 C64 52 72 44 72 34" stroke={STEEL} strokeWidth="4" fill="none" strokeLinecap="round" />
      <polygon points={arrowHead(27, 29, -95, 8)} fill={STEEL} />
      <polygon points={arrowHead(73, 29, -85, 8)} fill={STEEL} />
      <circle cx="50" cy="51" r="4.5" fill={STEEL_DARK} />
    </>
  ),
  // Load Fire: a canister of it.
  flame: (
    <>
      <rect x="36" y="10" width="28" height="48" rx="7" fill="#9a3226" />
      <rect x="34" y="8" width="32" height="6" rx="2" fill={STEEL_DARK} />
      <rect x="34" y="54" width="32" height="6" rx="2" fill={STEEL_DARK} />
      <path d="M59 16 C62 28 62 42 59 52" stroke="#fff" strokeOpacity="0.22" strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d="M50 20 C58 28 60 36 57 43 C55 48 52 50 50 50 C45 50 42 46 42 42 C42 36 47 33 47 28 C49 31 50 33 50 36 C53 31 53 25 50 20 Z" fill="#ffb14a" />
      <path d="M50 36 C54 40 54 46 50 48 C47 48 46 45 47 42 C48 40 49 38 50 36 Z" fill="#fff0a0" />
    </>
  ),
  // Fire Launcher.
  launcher: (
    <>
      <circle cx="13" cy="47" r="7" fill="#fff" opacity="0.25" />
      <circle cx="21" cy="54" r="5" fill="#fff" opacity="0.2" />
      <g transform="rotate(-16 40 40)">
        <rect x="14" y="34" width="50" height="13" rx="3" fill="#4c5a3a" />
        <rect x="60" y="32" width="7" height="17" rx="2" fill="#38442a" />
        <rect x="30" y="47" width="6" height="11" rx="2" fill="#2c3420" />
        <rect x="44" y="47" width="5" height="8" rx="1.5" fill="#2c3420" />
      </g>
      <path d="M71 25 C77 21 83 18 88 15" stroke="#ffd27a" strokeWidth="2" strokeDasharray="3 3" opacity="0.75" />
      <ellipse cx="90" cy="13" rx="6" ry="3.5" fill="#d9822b" transform="rotate(-30 90 13)" />
    </>
  ),
  // Jesus Take the Wheel.
  wheel: (
    <>
      <path d={rays(50, 36, 24, 44, 16)} stroke="#fff6d0" strokeWidth="1.4" opacity="0.45" />
      <ellipse cx="50" cy="9" rx="15" ry="3.8" fill="none" stroke="#ffe38a" strokeWidth="2.6" />
      <circle cx="50" cy="36" r="20" fill="none" stroke="#2a2a2e" strokeWidth="6" />
      <path d="M50 36 L31 42 M50 36 L69 42 M50 36 V55" stroke="#2a2a2e" strokeWidth="5" />
      <circle cx="50" cy="36" r="6" fill="#3a3a40" stroke="#ffe38a" strokeWidth="1.5" />
    </>
  ),
  // Get Up, You Pansy: a hand to pull you up.
  hand: (
    <>
      <circle cx="50" cy="31" r="20" fill="#fff6d0" opacity="0.25" />
      <path d="M88 -2 C78 9 67 17 58 23" stroke={SKIN} strokeWidth="11" strokeLinecap="round" />
      <path d="M12 66 C22 56 33 45 42 38" stroke={TAN_SHADE} strokeWidth="11" strokeLinecap="round" />
      <ellipse cx="45" cy="35" rx="8" ry="6.5" fill={TAN_SHADE} transform="rotate(-40 45 35)" />
      <ellipse cx="55" cy="27" rx="8" ry="6.5" fill={SKIN} transform="rotate(-40 55 27)" />
      <path d="M48 26 C49.5 30 51.5 32 55 33" stroke={SKIN_SHADE} strokeWidth="2" fill="none" strokeLinecap="round" />
    </>
  ),
  // Suppressing Fire.
  bullets: (
    <>
      {[16, 32, 48].map((y, i) => (
        <g key={y} transform={`translate(${i === 1 ? -10 : 0} 0)`}>
          <path d={`M4 ${y} H54`} stroke="#ffd27a" strokeOpacity="0.55" strokeWidth="2" />
          <path d={`M54 ${y - 4.5} H70 C78 ${y - 4.5} 84 ${y} 84 ${y} C84 ${y} 78 ${y + 4.5} 70 ${y + 4.5} H54 Z`} fill={GOLD} stroke="#8a5a1a" strokeWidth="1" />
          <path d={`M55 ${y - 4.5} V${y + 4.5}`} stroke="#8a5a1a" strokeWidth="2" />
        </g>
      ))}
    </>
  ),
  // Shoot.
  gun: (
    <>
      <polygon points={star(81, 24, 11)} fill="#ffd84a" />
      <polygon points={star(81, 24, 5)} fill="#fff" />
      <path d="M42 30 C42 40 52 40 52 30" stroke="#3a3f48" strokeWidth="2.6" fill="none" />
      <path d="M16 18 H72 V30 H44 L40 50 H24 L28 30 H16 Z" fill="#3a3f48" />
      <path d="M16 18 H72 V22 H16 Z" fill="#5a606c" />
      <path d="M29 33 L38 34 L35 47 L26 46 Z" fill="#6b4a2a" />
    </>
  ),
  // Punch Sequence.
  fist: (
    <>
      <path d="M6 22 H24 M2 32 H22 M6 42 H24" stroke="#fff" strokeOpacity="0.55" strokeWidth="3" strokeLinecap="round" />
      <rect x="26" y="22" width="16" height="20" rx="3" fill="#c0392b" />
      <rect x="40" y="18" width="28" height="28" rx="8" fill={SKIN} />
      <path d="M47 18 V30 M54 18 V30 M61 18 V30" stroke="#b88a62" strokeWidth="1.6" />
      <path d="M40 32 C47 31 52 34 53 39" stroke="#b88a62" strokeWidth="1.6" fill="none" />
      <polygon points={star(82, 31, 12)} fill="#fff6b0" opacity="0.9" />
    </>
  ),
  // Overheat.
  heat: (
    <>
      <path d="M22 56 C17 48 27 42 22 33 C18 26 25 20 22 12 M78 56 C73 48 83 42 78 33 C74 26 81 20 78 12" stroke="#ffd27a" strokeWidth="3" fill="none" strokeLinecap="round" />
      <rect x="43" y="4" width="14" height="44" rx="7" fill="#f2f2f2" />
      <circle cx="50" cy="50" r="11" fill="#e0412e" stroke="#f2f2f2" strokeWidth="2.5" />
      <rect x="47" y="12" width="6" height="36" rx="3" fill="#e0412e" />
      <path d="M57 14 H61 M57 22 H61 M57 30 H61 M57 38 H61" stroke="#f2f2f2" strokeWidth="1.5" />
    </>
  ),
  // Cooldown.
  snow: (
    <g stroke="#f0f9ff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none">
      {[0, 60, 120].map((angle) => (
        <g key={angle} transform={`rotate(${angle} 50 32)`}>
          <path d="M50 8 V56" />
          <path d="M44 14 L50 20 L56 14 M44 50 L50 44 L56 50" />
        </g>
      ))}
    </g>
  ),
  // Shield Stance: a round shield.
  shield: (
    <>
      <circle cx="50" cy="32" r="25" fill="#7a5530" stroke={GOLD} strokeWidth="3.5" />
      <path d="M50 8 V56 M26 32 H74" stroke="#5e3f20" strokeWidth="2" />
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
        <circle key={i} cx={50 + Math.cos((i * Math.PI) / 4 + 0.4) * 19} cy={32 + Math.sin((i * Math.PI) / 4 + 0.4) * 19} r="1.4" fill={GOLD} />
      ))}
      <circle cx="50" cy="32" r="8" fill={STEEL} stroke={STEEL_DARK} strokeWidth="2" />
    </>
  ),
  // Aggro Stance: claw marks.
  claws: (
    <g stroke="#ff5a46" strokeWidth="5.5" strokeLinecap="round" fill="none">
      <path d="M28 6 C40 20 44 38 40 60" />
      <path d="M46 4 C58 18 62 36 58 60" />
      <path d="M64 6 C76 20 80 38 76 58" />
    </g>
  ),
  // Tool Call.
  wrench: (
    <g transform="rotate(-45 50 32)">
      <rect x="45.5" y="14" width="9" height="38" rx="3" fill={STEEL} />
      <path d="M38 18 V8 C38 -2 62 -2 62 8 V18 H55 V8 H45 V18 Z" fill={STEEL} />
      <circle cx="50" cy="56" r="9" fill={STEEL} />
      <circle cx="50" cy="56" r="4.5" fill="#2a4a6a" />
    </g>
  ),
  // Intercept Query: a Thread caught in a net.
  net: (
    <>
      <path d="M55 42 L90 62" stroke="#8a6a3a" strokeWidth="4" strokeLinecap="round" />
      <path d="M24 20 H60 M22 28 H62 M24 36 H60 M34 10 V46 M42 8 V48 M50 10 V46" stroke="#e2d4ad" strokeWidth="1" opacity="0.75" />
      <circle cx="42" cy="28" r="20" fill="#fff" fillOpacity="0.1" stroke="#e2d4ad" strokeWidth="3" />
      <circle cx="45" cy="31" r="6" fill="#6fd08c" stroke="#3f9a5a" strokeWidth="1.5" />
    </>
  ),
  // Loopback.
  loop: (
    <>
      <path d="M60 14.7 A20 20 0 1 0 69.7 35.5" stroke="#fff" strokeWidth="5" fill="none" strokeLinecap="round" />
      <polygon points={arrowHead(71.2, 25, -80, 11)} fill="#fff" />
      <circle cx="50" cy="32" r="6" fill="#6fd08c" />
    </>
  ),
  // Hedge: a hedge, and a market that goes both ways.
  chart: (
    <>
      <path d="M8 22 L26 13 L40 21 L56 9 L72 17 L90 7" stroke="#fff" strokeWidth="2.5" fill="none" strokeLinejoin="round" strokeLinecap="round" opacity="0.85" />
      <rect x="16" y="34" width="68" height="22" rx="9" fill="#3f8a3a" />
      {[24, 36, 48, 60, 72].map((x) => (
        <circle key={x} cx={x + 2} cy="36" r="7" fill="#4fa04a" />
      ))}
      <path d="M24 46 h2 M36 50 h2 M52 44 h2 M66 50 h2 M74 42 h2 M44 52 h2" stroke="#2f6a2a" strokeWidth="2" strokeLinecap="round" />
      <rect x="26" y="56" width="48" height="7" rx="1.5" fill="#6b4a2a" />
    </>
  ),
  // Board Meeting: piles of money.
  coins: (
    <>
      {[
        [28, 3],
        [50, 5],
        [72, 4],
      ].map(([x, count]) => (
        <g key={x}>
          {Array.from({ length: count }, (_, i) => {
            const y = 52 - i * 6
            return (
              <g key={i}>
                <path d={`M${x - 12} ${y} V${y + 3} A12 4.5 0 0 0 ${x + 12} ${y + 3} V${y} Z`} fill="#a8781e" />
                <ellipse cx={x} cy={y} rx="12" ry="4.5" fill={GOLD} stroke="#a8781e" strokeWidth="0.8" />
              </g>
            )
          })}
        </g>
      ))}
    </>
  ),
}

/** The picture in a card's frame: the art it names, or one for its type. It fills its frame, cropped to fit. */
export function CardArt({ art, type }: { art: string; type: CardType }) {
  const id = useSvgId()
  const [middle, edge] = CARD_SKY[type] ?? CARD_SKY.skill
  return (
    <svg viewBox="0 0 100 64" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <radialGradient id={`${id}-sky`} cx="50%" cy="45%" r="70%">
          <stop offset="0" stopColor={middle} />
          <stop offset="1" stopColor={edge} />
        </radialGradient>
      </defs>
      <rect x="-50" y="-50" width="200" height="164" fill={`url(#${id}-sky)`} />
      {ART[art] ?? ART[type] ?? ART.skill}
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

const RESOURCE_ICONS: Record<string, ReactNode> = {
  tweets: (
    <>
      <path d="M6 13 L1 9.5 L3 16 Z" fill="#2f86cf" />
      <ellipse cx="11" cy="14" rx="7" ry="5.5" fill="#4aa8f0" />
      <circle cx="17" cy="9" r="4" fill="#4aa8f0" />
      <path d="M20.5 7.8 L24 9 L20.5 10.4 Z" fill="#f2b33d" />
    </>
  ),
  prayers: <path d="M10 2 H14 V7.5 H19.5 V11.5 H14 V22 H10 V11.5 H4.5 V7.5 H10 Z" fill="#f3d27a" stroke="#9a6a1a" strokeWidth="1" strokeLinejoin="round" />,
  threads: (
    <>
      <rect x="7" y="6.5" width="10" height="11" fill="#6fd08c" />
      <path d="M7 9 L17 11 M7 13 L17 15" stroke="#3f9a5a" strokeWidth="1" />
      <rect x="5" y="3" width="14" height="3.5" rx="1" fill="#b8865a" />
      <rect x="5" y="17.5" width="14" height="3.5" rx="1" fill="#b8865a" />
    </>
  ),
  subscribers: (
    <>
      <circle cx="12" cy="8" r="4.5" fill="#c9d1dc" />
      <path d="M3.5 21 C4 15 8 13 12 13 C16 13 20 15 20.5 21 Z" fill="#c9d1dc" />
    </>
  ),
}

/** A resource's mark, such as a bird for Tweets: a diamond for one with none of its own. */
export function ResourceIcon({ id }: { id: string }) {
  return (
    <svg className="res-icon" viewBox="0 0 24 24" aria-hidden="true">
      {RESOURCE_ICONS[id] ?? <path d="M12 2 L21 12 L12 22 L3 12 Z" fill={GOLD} />}
    </svg>
  )
}

/** A twenty-sided die, in the color of the text around it. */
export function D20Icon() {
  return (
    <svg className="d20" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 1.5 L21.5 7 V17 L12 22.5 L2.5 17 V7 Z" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M12 6.5 L18 16 H6 Z M12 1.5 V6.5 M21.5 7 L18 16 M2.5 7 L6 16 M12 22.5 L6 16 M12 22.5 L18 16 M2.5 7 L12 6.5 L21.5 7" stroke="currentColor" strokeWidth="0.9" fill="none" strokeLinejoin="round" opacity="0.6" />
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
