import { Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { Session, SessionState } from '../session/session'
import { ago } from './time'
import './Notes.css'

export function Notes({ session, state }: { session: Session, state: SessionState }) {
  const layer = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState<string | null>(null)

  useEffect(() => session.viewer.onFrame(() => {
    for (const element of layer.current?.querySelectorAll<HTMLElement>('[data-at]') ?? []) {
      const { x, y, hidden } = session.viewer.toScreen(JSON.parse(element.dataset.at!))
      element.style.transform = `translate3d(${x}px, ${y}px, 0)`
      element.style.visibility = hidden ? 'hidden' : ''
    }
  }), [session])

  return (
    <div className="notes" ref={layer}>
      {state.notes.map((note, index) => (
        <div key={note.id} className={`pin ${open === note.id ? 'open' : ''}`} data-at={JSON.stringify(note.at)} data-testid="pin">
          <button className="pin-dot" onClick={() => setOpen(open === note.id ? null : note.id)} aria-label={`Note ${index + 1}`}>
            {index + 1}
          </button>
          <div className="pin-card glass">
            <p>{note.text}</p>
            <footer>
              <span>{[note.object, ago(Date.parse(note.createdAt))].filter(Boolean).join(' · ')}</span>
              <button className="icon-button small" onClick={() => session.deleteNote(note.id)} aria-label="Delete note">
                <Trash2 size={14} />
              </button>
            </footer>
          </div>
        </div>
      ))}

      {state.draft && <Composer key={state.draft.at.join()} session={session} at={state.draft.at} object={state.draft.object} />}
    </div>
  )
}

function Composer({ session, at, object }: { session: Session, at: number[], object: string | null }) {
  const [text, setText] = useState('')

  function keys(event: KeyboardEvent) {
    if (event.key === 'Escape') session.cancelNote()
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) session.saveNote(text)
  }

  return (
    <div className="pin composing" data-at={JSON.stringify(at)}>
      <span className="pin-dot">+</span>
      <form className="composer glass" onSubmit={event => { event.preventDefault(); session.saveNote(text) }}>
        {object && <span className="composer-object">On {object}</span>}
        <textarea autoFocus value={text} onChange={event => setText(event.target.value)} onKeyDown={keys} placeholder="What should change here?" rows={3} />
        <footer>
          <span><kbd>⌘</kbd> <kbd>↵</kbd></span>
          <button type="button" className="button quiet small" onClick={session.cancelNote}>Cancel</button>
          <button type="submit" className="button primary small" disabled={!text.trim()}>Pin note</button>
        </footer>
      </form>
    </div>
  )
}
