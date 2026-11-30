import { useState, type FormEvent } from 'react'
import { CODE_LENGTH, cleanCode } from '../net/protocol'
import { createSave, deleteSave, listSaves, type SaveMeta } from '../storage'
import { Logo } from './art'

const NAME = 'slaythed.name'

interface Props {
  onHost(saveId: string): void
  onJoin(code: string, name: string): void
}

export function Home({ onHost, onJoin }: Props) {
  const [code, setCode] = useState(() => cleanCode(new URLSearchParams(location.search).get('room') ?? ''))
  const [name, setName] = useState(() => localStorage.getItem(NAME) ?? '')
  const [saves, setSaves] = useState(listSaves)
  const [title, setTitle] = useState('')

  function join(event: FormEvent) {
    event.preventDefault()
    localStorage.setItem(NAME, name.trim())
    onJoin(code, name.trim())
  }

  function create(event: FormEvent) {
    event.preventDefault()
    onHost(createSave(title || `Session ${saves.length + 1}`).id)
  }

  function remove(save: SaveMeta) {
    if (!confirm(`Delete "${save.name}" and everything saved in it? This cannot be undone.`)) return
    deleteSave(save.id)
    setSaves(listSaves())
  }

  return (
    <main className="home">
      <header className="title">
        <Logo />
        <div>
          <h1>Slaythed</h1>
          <p>Card combat for the table: the party against the master.</p>
        </div>
      </header>
      <div className="home-grid">
        <section className="panel">
          <h2>Join a room</h2>
          <form className="form" onSubmit={join}>
            <label>
              Room code
              <input
                className="code-input"
                value={code}
                onChange={(event) => setCode(cleanCode(event.target.value))}
                placeholder="ABCDE"
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
              />
            </label>
            <label>
              Your name
              <input value={name} onChange={(event) => setName(event.target.value)} maxLength={20} placeholder="The name the others know you by" autoFocus={code.length === CODE_LENGTH} />
            </label>
            <button className="primary" disabled={code.length !== CODE_LENGTH || !name.trim()}>
              Join
            </button>
          </form>
        </section>
        <section className="panel">
          <h2>Be the master</h2>
          <p className="muted">Sessions are saved in this browser. Each keeps its room code, so the players can come back to it.</p>
          {saves.length > 0 && (
            <ul className="list saves">
              {saves.map((save, i) => (
                <li key={save.id} className="row">
                  <span className="grow">
                    <strong>{save.name}</strong>
                    <span>
                      Room {save.code} · {new Date(save.updatedAt).toLocaleString()}
                    </span>
                  </span>
                  <button className={i === 0 ? 'primary small' : 'small'} onClick={() => onHost(save.id)}>
                    {i === 0 ? 'Continue' : 'Open'}
                  </button>
                  <button className="ghost small danger" onClick={() => remove(save)} aria-label={`Delete ${save.name}`}>
                    Delete
                  </button>
                </li>
              ))}
            </ul>
          )}
          <form className="new-save" onSubmit={create}>
            <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder={`Session ${saves.length + 1}`} aria-label="New session's name" maxLength={40} />
            <button className={saves.length ? '' : 'primary'}>New session</button>
          </form>
        </section>
      </div>
    </main>
  )
}
