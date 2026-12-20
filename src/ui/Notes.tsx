import { Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import type { Vector3Tuple } from 'three'
import type { Session, SessionState } from '../session/session'
import { ago } from './time'
import './Notes.css'

type PinProps = { session: Session, at: Vector3Tuple, className: string, children: ReactNode }

function Pin({ session, at, className, children }: PinProps) {
  const element = useRef<HTMLDivElement>(null)

  useEffect(() => session.viewer.onFrame(() => {
    const { x, y, hidden } = session.viewer.toScreen(at)
    element.current?.style.setProperty('transform', `translate3d(${x}px, ${y}px, 0)`)
    element.current?.style.setProperty('visibility', hidden ? 'hidden' : '')
  }), [session, at])

  return <div ref={element} className={className}>{children}</div>
}

export function Notes({ session, state }: { session: Session, state: SessionState }) {
  const [open, setOpen] = useState<string | null>(null)

  return (
    <div className="notes">
      {state.notes.map((note, index) => (
        <Pin key={note.id} session={session} at={note.at} className={`pin ${open === note.id ? 'open' : ''}`}>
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
        </Pin>
      ))}

      {state.draft && <Composer key={state.draft.at.join()} session={session} at={state.draft.at} object={state.draft.object} />}
    </div>
  )
}

function Composer({ session, at, object }: { session: Session, at: Vector3Tuple, object: string | null }) {
  const [text, setText] = useState('')

  function keys(event: KeyboardEvent) {
    if (event.key === 'Escape') session.cancelNote()
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) session.saveNote(text)
  }

  return (
    <Pin session={session} at={at} className="pin composing">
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
    </Pin>
  )
}
