import { Check, MapPinPlus, X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { inTodoPanel, isWritingInModel, openTodoIn, type Session, type SessionState } from '../session/session'
import type { Spot } from '../studio/todos'
import { Composer } from './Composer'
import { summary, Thread } from './Thread'
import { ago } from './time'
import { activeIn, completeTodo, labels } from './Todos'
import './Pins.css'

const SIDE_ROOM = 750
const TOP_ROOM = 440
const BELOW_POINT = 45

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
  const inPanel = inTodoPanel(state)

  return (
    <div className="pins">
      {activeIn(state.todos).map((todo, index) => {
        if (!todo.pin || (roofed && session.viewer.isUnderRoof(session.viewer.pointOf(todo.pin)))) return null
        const open = openTodoIn(state) === todo.id

        return (
          <Pin key={todo.id} session={session} spot={todo.pin} className={`pin ${todo.state} ${open ? 'open' : ''}`}>
            <button className="plate pin-dot" onClick={() => open ? session.closeTodo() : session.openTodo(todo.id)} aria-label={`To-do ${index + 1}`}>
              {index + 1}
            </button>

            {open && !inPanel ? (
              <section className="pin-card pin-thread glass" aria-label={`Conversation about to-do ${index + 1}`}>
                <header>
                  <h2>{todo.pin.object ?? 'To-do'}</h2>
                  <button className="icon-button small" onClick={() => completeTodo(session, todo.id)} aria-label="Mark as done"><Check size={15} /></button>
                  <button className="icon-button small" onClick={session.closeTodo} aria-label="Close"><X size={15} /></button>
                </header>
                <Thread session={session} state={state} todo={todo} onClose={session.closeTodo} />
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

      {state.talk.at === 'spot' && (
        <Pin session={session} spot={state.talk.spot} className="pin composing">
          <span className="plate pin-dot">+</span>
          <div className="pin-card pin-draft">
            <Composer session={session} state={state} about={state.talk.spot.object && `On ${state.talk.spot.object}`} placeholder="What should change here?" onCancel={session.closeTodo} />
          </div>
        </Pin>
      )}
    </div>
  )
}

export function TodoHere({ session, state }: { session: Session, state: SessionState }) {
  const element = useRef<HTMLDivElement>(null)
  const point = state.selection?.point

  useEffect(() => session.viewer.onFrame(() => {
    if (!point) return
    const { x, y, hidden } = session.viewer.toScreen(point)
    element.current?.style.setProperty('transform', `translate3d(${x}px, ${y + BELOW_POINT}px, 0) translateX(-50%)`)
    element.current?.style.setProperty('visibility', hidden ? 'hidden' : '')
  }), [session, point])

  if (!point || isWritingInModel(state) || state.preview || (state.mode === 'edit' && state.movable)) return null

  return (
    <div ref={element} className="handles">
      <TodoButton session={session} />
    </div>
  )
}

export function TodoButton({ session }: { session: Session }) {
  return (
    <button className="plate todo-here" tabIndex={-1} aria-label="Add a to-do here" data-tip="Add a to-do here" onClick={session.todoAtSelection}>
      <MapPinPlus size={17} />
    </button>
  )
}
