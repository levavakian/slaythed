import { useSyncExternalStore, type ReactNode } from 'react'
import { fighterDef } from '../game/content'
import { Logo, Portrait, SpeakerIcon } from './art'
import { soundSwitch } from './sound'

export function classes(...names: (string | false | null | undefined)[]): string {
  return names.filter(Boolean).join(' ')
}

/** A character's or enemy's portrait, at the size its container gives it. */
export function Avatar({ defId }: { defId: string }) {
  const def = fighterDef(defId)
  return (
    <span className="avatar">
      <Portrait look={def.look} hue={def.hue} />
    </span>
  )
}

/** Turns the game's sounds on or off, for this browser. */
export function SoundToggle() {
  const { on } = useSyncExternalStore(soundSwitch.subscribe, soundSwitch.getSnapshot)
  return (
    <button className="ghost small sound" aria-label="Sound" aria-pressed={on} title={on ? 'Sound on' : 'Sound off'} onClick={() => soundSwitch.toggle()}>
      <SpeakerIcon on={on} />
    </button>
  )
}

export type Tone = 'ok' | 'warn' | 'bad'

export function Pill({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={classes('pill', tone)}>{children}</span>
}

/** A whole screen that says one thing, with one way on. */
export function Notice({ title, text, action, onAction }: { title: string; text: string; action: string; onAction(): void }) {
  return (
    <main className="notice">
      <div className="panel">
        <Logo />
        <h1>{title}</h1>
        <p>{text}</p>
        <button className="primary" onClick={onAction}>
          {action}
        </button>
      </div>
    </main>
  )
}
