import { Check, X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import type { Session, SessionState } from '../session/session'
import type { Spot } from '../studio/todos'
import { Composer } from './Composer'
import { summary, Thread } from './Thread'
import { ago } from './time'
import { activeIn, completeTodo, labels } from './Todos'
import './Pins.css'

const SIDE_ROOM = 750
const TOP_ROOM = 440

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
  const inPanel = state.panel === 'todo' && state.sidebarOpen

  return (
    <div className="pins">
      {activeIn(state.todos).map((todo, index) => {
        if (!todo.pin || (roofed && session.viewer.isUnderRoof(session.viewer.pointOf(todo.pin)))) return null
        const open = state.todo === todo.id

        return (
          <Pin key={todo.id} session={session} spot={todo.pin} className={`pin ${todo.state} ${open ? 'open' : ''}`}>
            <button className="plate pin-dot" onClick={() => session.openTodo(open ? null : todo.id)} aria-label={`To-do ${index + 1}`}>
              {index + 1}
            </button>

            {open && !inPanel ? (
              <section className="pin-card pin-thread glass" aria-label={`Conversation about to-do ${index + 1}`}>
                <header>
                  <h2>{todo.pin.object ?? 'To-do'}</h2>
                  <button className="icon-button small" onClick={() => completeTodo(session, todo.id)} aria-label="Mark as done"><Check size={15} /></button>
                  <button className="icon-button small" onClick={() => session.openTodo(null)} aria-label="Close"><X size={15} /></button>
                </header>
                <Thread session={session} state={state} todo={todo} onClose={() => session.openTodo(null)} />
              </section>
            ) : !open && (
              <div className="pin-card glass">
                <p>{summary(todo.messages.at(-1)!)}</p>
                <small>{[labels[todo.state], ago(todo.messages.at(-1)!.sentAt)].join(' · ')}</small>
              </div>
            )}
          </Pin>
        )
      })}

      {state.draft && (
        <Pin session={session} spot={state.draft} className="pin composing">
          <span className="plate pin-dot">+</span>
          <div className="pin-card pin-draft">
            <Composer session={session} state={state} about={state.draft.object && `On ${state.draft.object}`} placeholder="What should change here?" onCancel={session.cancelTodo} />
          </div>
        </Pin>
      )}
    </div>
  )
}
