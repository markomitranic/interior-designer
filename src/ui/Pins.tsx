import { Check } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import type { Session, SessionState } from '../session/session'
import type { Spot } from '../studio/todos'
import { ago } from './time'
import { completeTodo } from './Todos'
import './Pins.css'

const SIDE_ROOM = 750
const TOP_ROOM = 200

type PinProps = { session: Session, spot: Spot, className: string, children: ReactNode }

function Pin({ session, spot, className, children }: PinProps) {
  const element = useRef<HTMLDivElement>(null)

  useEffect(() => session.viewer.onFrame(() => {
    const { x, y, hidden } = session.viewer.toScreen(session.viewer.pointOf(spot))
    element.current?.style.setProperty('transform', `translate3d(${x}px, ${y}px, 0)`)
    element.current?.style.setProperty('visibility', hidden ? 'hidden' : '')
    element.current?.toggleAttribute('data-left', x > innerWidth - SIDE_ROOM)
    element.current?.toggleAttribute('data-below', y < TOP_ROOM)
  }), [session, spot])

  return <div ref={element} className={className}>{children}</div>
}

export function Pins({ session, state }: { session: Session, state: SessionState }) {
  const roofed = state.walls === 'roof' && !state.inside

  return (
    <div className="pins">
      {state.todos.map((todo, index) => roofed && session.viewer.isUnderRoof(session.viewer.pointOf(todo)) ? null : (
        <Pin key={todo.id} session={session} spot={todo} className={`pin ${state.todo === todo.id ? 'open' : ''}`}>
          <button className="plate pin-dot" onClick={() => session.openTodo(state.todo === todo.id ? null : todo.id)} aria-label={`To-do ${index + 1}`}>
            {index + 1}
          </button>
          <div className="pin-card glass">
            <p>{todo.text}</p>
            <footer>
              <span>{[todo.object, ago(Date.parse(todo.createdAt))].filter(Boolean).join(' · ')}</span>
              <button className="icon-button small" onClick={() => completeTodo(session, todo, index)} aria-label="Mark as done">
                <Check size={15} />
              </button>
            </footer>
          </div>
        </Pin>
      ))}

      {state.draft && <Composer key={state.draft.at.join()} session={session} spot={state.draft} />}
    </div>
  )
}

function Composer({ session, spot }: { session: Session, spot: Spot }) {
  const [text, setText] = useState('')

  function keys(event: KeyboardEvent) {
    if (event.key === 'Escape') session.cancelTodo()
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) session.saveTodo(text)
  }

  return (
    <Pin session={session} spot={spot} className="pin composing">
      <span className="plate pin-dot">+</span>
      <form className="composer glass" onSubmit={event => { event.preventDefault(); session.saveTodo(text) }}>
        {spot.object && <span className="composer-object">On {spot.object}</span>}
        <textarea autoFocus value={text} onChange={event => setText(event.target.value)} onKeyDown={keys} placeholder="What should change here?" rows={3} />
        <footer>
          <span><kbd>⌘</kbd> <kbd>↵</kbd></span>
          <button type="button" className="button quiet small" onClick={session.cancelTodo}>Cancel</button>
          <button type="submit" className="button primary small" disabled={!text.trim()}>Add to-do</button>
        </footer>
      </form>
    </Pin>
  )
}
