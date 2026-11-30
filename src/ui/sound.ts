// The game's few sounds, synthesized with the Web Audio API as they play: like the art
// (human/design.md), none is recorded or generated. They play for whoever plays the card, on their
// own device, and a switch in the top bar turns them off (section 1).

import { Store } from '../net/store'

export type Sound = 'pick' | 'play' | 'hit' | 'block' | 'reject'

const KEY = 'slaythed.sound'

/** Whether sounds play, as chosen in this browser. */
class SoundSwitch extends Store<{ on: boolean }> {
  constructor() {
    super({ on: stored() !== 'off' })
  }

  toggle() {
    const on = !this.snapshot.on
    try {
      localStorage.setItem(KEY, on ? 'on' : 'off')
    } catch {
      // Not kept, then: it holds for this visit.
    }
    this.set({ on })
    playSound('pick')
  }
}

function stored(): string | null {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

export const soundSwitch = new SoundSwitch()

interface Engine {
  ctx: AudioContext
  out: AudioNode
  /** A second of white noise, for swishes and thumps. */
  noise: AudioBuffer
}

let engine: Engine | null = null

/**
 * Starts the sound engine, or wakes it. Browsers let a page start making sounds only while the
 * player touches it, so the hand calls this on every press, before any sound is due.
 */
export function wakeSound(): Engine | null {
  if (!soundSwitch.getSnapshot().on) return null
  try {
    if (!engine) {
      const ctx = new AudioContext()
      const limiter = ctx.createDynamicsCompressor()
      limiter.threshold.value = -10
      limiter.ratio.value = 10
      limiter.connect(ctx.destination)
      const out = ctx.createGain()
      out.gain.value = 0.7
      out.connect(limiter)
      const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
      const samples = noise.getChannelData(0)
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
      engine = { ctx, out, noise }
    }
    if (engine.ctx.state === 'suspended') void engine.ctx.resume()
    return engine
  } catch {
    return null
  }
}

export function playSound(sound: Sound) {
  const e = wakeSound()
  if (e) SOUNDS[sound](e, e.ctx.currentTime + 0.01)
}

const SOUNDS: Record<Sound, (e: Engine, t: number) => void> = {
  /** A card taken from the hand: a light flick. */
  pick: (e, t) => {
    hiss(e, t, { filter: 'bandpass', from: 2000, to: 5000, q: 0.9, length: 0.07, volume: 1.6 })
  },
  /** A card let go of, on its way: a swish. */
  play: (e, t) => {
    hiss(e, t, { filter: 'bandpass', from: 700, to: 3200, q: 0.8, length: 0.22, attack: 0.06, volume: 1.3 })
  },
  /** An attack landing: a slash and a thump. */
  hit: (e, t) => {
    hiss(e, t, { filter: 'bandpass', from: 3400, to: 600, q: 1.2, length: 0.12, volume: 1.2 })
    tone(e, t, { wave: 'sine', from: 160, to: 48, length: 0.24, volume: 0.8 })
    tone(e, t, { wave: 'triangle', from: 340, to: 120, length: 0.09, volume: 0.35 })
  },
  /** Block raised: a short ring of metal. */
  block: (e, t) => {
    hiss(e, t, { filter: 'highpass', from: 3500, length: 0.04, volume: 0.6 })
    tone(e, t, { wave: 'triangle', from: 587, length: 0.45, volume: 0.45 })
    tone(e, t, { wave: 'sine', from: 1179, length: 0.32, volume: 0.2 })
    tone(e, t, { wave: 'sine', from: 1761, length: 0.2, volume: 0.12 })
  },
  /** A play refused, the card going back to the hand: a low "uh-uh". */
  reject: (e, t) => {
    hiss(e, t, { filter: 'lowpass', from: 500, length: 0.08, volume: 0.6 })
    tone(e, t, { wave: 'triangle', from: 247, to: 233, length: 0.11, volume: 0.4 })
    tone(e, t, { wave: 'triangle', at: 0.12, from: 185, to: 175, length: 0.2, volume: 0.4 })
  },
}

interface ToneOptions {
  wave: OscillatorType
  /** Its pitch in Hz, sliding to `to` when given. */
  from: number
  to?: number
  /** Seconds after the sound starts. */
  at?: number
  length: number
  volume: number
  attack?: number
}

function tone(e: Engine, start: number, { wave, from, to, at = 0, length, volume, attack = 0.004 }: ToneOptions) {
  const t = start + at
  const osc = e.ctx.createOscillator()
  osc.type = wave
  osc.frequency.setValueAtTime(from, t)
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + length)
  osc.connect(envelope(e, t, attack, length, volume))
  osc.start(t)
  osc.stop(t + length + 0.05)
}

interface HissOptions {
  filter: BiquadFilterType
  /** The filter's frequency in Hz, sliding to `to` when given. */
  from: number
  to?: number
  q?: number
  at?: number
  length: number
  volume: number
  attack?: number
}

function hiss(e: Engine, start: number, { filter, from, to, q = 1, at = 0, length, volume, attack = 0.004 }: HissOptions) {
  const t = start + at
  const source = e.ctx.createBufferSource()
  source.buffer = e.noise
  const shape = e.ctx.createBiquadFilter()
  shape.type = filter
  shape.Q.value = q
  shape.frequency.setValueAtTime(from, t)
  if (to) shape.frequency.exponentialRampToValueAtTime(to, t + length)
  source.connect(shape).connect(envelope(e, t, attack, length, volume))
  source.start(t, Math.random() * 0.5)
  source.stop(t + length + 0.05)
}

/** A gain that rises quickly to volume and dies away by the end. */
function envelope(e: Engine, t: number, attack: number, length: number, volume: number): GainNode {
  const gain = e.ctx.createGain()
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.exponentialRampToValueAtTime(volume, t + attack)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length)
  gain.connect(e.out)
  return gain
}
