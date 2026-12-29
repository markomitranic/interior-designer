import { MapPinPlus, X } from 'lucide-react'
import { useEffect, useRef, type ReactNode, type WheelEvent as Wheel } from 'react'
import { inTodoPanel, isWritingInModel, openTodoIn, type Session, type SessionState } from '../session/session'
import { activeIn, type Spot } from '../studio/todos'
import { AnswerBox } from './AnswerBox'
import { Composer } from './Composer'
import { summary, Thread } from './Thread'
import { ago } from './time'
import { decisionsOf, labels } from './Todos'
import './Pins.css'

const SIDE_ROOM = 750
const TOP_ROOM = 440
const BELOW_POINT = 45
const BESIDE = 30

type PinProps = { session: Session, spot: Spot, beside?: number, className: string, children: ReactNode }

function Pin({ session, spot, beside = 0, className, children }: PinProps) {
  const element = useRef<HTMLDivElement>(null)

  useEffect(() => session.viewer.onFrame(() => {
    const { x, y, hidden } = session.viewer.toScreen(session.viewer.pointOf(spot))
    element.current?.style.setProperty('transform', `translate3d(${x + beside * BESIDE}px, ${y}px, 0)`)
    element.current?.style.setProperty('visibility', hidden ? 'hidden' : '')
    element.current?.toggleAttribute('data-left', x > innerWidth - SIDE_ROOM)
    element.current?.toggleAttribute('data-below', y < TOP_ROOM)
  }), [session, spot, beside])

  return <div ref={element} className={className}>{children}</div>
}

const scrollTheModel = ({ nativeEvent }: Wheel) => {
  document.querySelector('.stage')?.dispatchEvent(new WheelEvent('wheel', nativeEvent))
}

export function Pins({ session, state, demo }: { session: Session, state: SessionState, demo: boolean }) {
  const roofed = state.walls === 'roof' && !state.inside
  const inPanel = inTodoPanel(state)
  const active = activeIn(state.todos)

  return (
    <div className="pins">
      {active.map((todo, index) => {
        if (!todo.pin || (roofed && session.viewer.isUnderRoof(session.viewer.pointOf(todo.pin)))) return null
        const open = openTodoIn(state) === todo.id
        const beside = active.slice(0, index).filter(({ pin }) => String(pin?.at) === String(todo.pin?.at)).length

        return (
          <Pin key={todo.id} session={session} spot={todo.pin} beside={beside} className={`pin ${todo.state} ${open ? 'open' : ''}`}>
            <button className="plate pin-dot" onWheel={scrollTheModel} onClick={() => open ? session.closeTodo() : session.openTodo(todo.id)} aria-label={`To-do ${index + 1}`}>
              {index + 1}
            </button>

            {open && !inPanel ? (
              <section className="pin-card pin-thread glass" aria-label={`Conversation about to-do ${index + 1}`}>
                <header>
                  <h2>{todo.pin.object ?? 'To-do'}</h2>
                  <button className="icon-button small" onClick={session.closeTodo} aria-label="Close"><X size={15} /></button>
                </header>
                <Thread session={session} todo={todo} />
                <AnswerBox session={session} state={state} todo={todo} decisions={decisionsOf(todo, state)} demo={demo} />
              </section>
            ) : !open && (
              <div className="pin-card glass" onWheel={scrollTheModel}>
                <p>{summary(todo.messages.at(-1)!)}</p>
                <small>{[todo.doing || labels[todo.state], ago(todo.messages.at(-1)!.sentAt)].join(' · ')}</small>
              </div>
            )}
          </Pin>
        )
      })}

      {state.talk.at === 'spot' && (
        <Pin session={session} spot={state.talk.spot} className="pin composing">
          <span className="plate pin-dot">+</span>
          <div className="pin-card pin-draft">
            <Composer session={session} state={state} placeholder="What should change here?" onCancel={session.closeTodo} />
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

  if (!point || isWritingInModel(state) || (state.mode === 'edit' && state.movable)) return null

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
