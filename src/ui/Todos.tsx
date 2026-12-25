import { Check, ChevronDown, Reply, RotateCcw, Trash2, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { composedIn, inTodoPanel, looseIn, openTodoIn, pointedAt, type Session, type SessionState } from '../session/session'
import { activeIn, type Todo, type TodoState } from '../studio/todos'
import type { Decision } from '../viewer/viewer'
import { PanelTitle } from './About'
import { AnswerBox, askedIn, isSettling, settle, SettleButton } from './AnswerBox'
import { Composer } from './Composer'
import { Prompt } from './Prompt'
import { LISTEN_PROMPT, ROOM_PROMPT } from './prompts'
import { DemoReply } from './SaveDemo'
import { Bubble, Thread } from './Thread'
import { toast } from './toast'
import './Todos.css'

export const labels: Record<TodoState, string> = { waiting: 'Waiting', working: 'Working', answered: 'Answered', inactive: 'Inactive', done: 'Done' }

export const decisionsOf = ({ id }: Todo, { decisions }: SessionState) => decisions.filter(({ todo }) => todo === id)

const saidLast = ({ messages }: Todo) => messages.at(-1)!

async function orSay(trying: Promise<string | null>) {
  const problem = await trying
  if (problem) toast(problem, { failed: true })
}

export function useAnswers(session: Session, state: SessionState) {
  const { todos } = state
  const open = openTodoIn(state)
  const watching = inTodoPanel(state)
  const seen = useRef<Map<string, TodoState>>(new Map())

  useEffect(() => {
    const active = activeIn(todos)
    const answered = active.find(({ id, state }) => state === 'answered' && id !== open && ['waiting', 'working'].includes(seen.current.get(id) ?? ''))
    seen.current = new Map(todos.map(({ id, state }) => [id, state]))
    if (!answered || watching) return

    toast(`Your AI answered to-do ${active.indexOf(answered) + 1}`, { action: { label: 'Open', run: () => session.showTodo(answered) } })
  }, [session, todos, open, watching])
}

type Numbered = { todo: Todo, number: number }

export function Todos({ session, state, name, demo }: { session: Session, state: SessionState, name: string, demo: boolean }) {
  const { todos, settled, talk } = state
  const list = useRef<HTMLDivElement>(null)
  const numbered: Numbered[] = activeIn(todos).map((todo, index) => ({ todo, number: index + 1 }))
  const answered = numbered.filter(({ todo }) => todo.state === 'answered').sort((a, b) => saidLast(b.todo).sentAt - saidLast(a.todo).sentAt)
  const working = numbered.filter(({ todo }) => todo.state !== 'answered')
  const inactive = todos.filter(({ state }) => state === 'inactive')
  const loose = looseIn(state)
  const isAlone = !demo && state.presence === 'away'
  const isEmpty = todos.length + settled.length + loose.length === 0
  const newest = todos.at(-1)?.id
  const seen = useRef(newest)

  useEffect(() => {
    if (seen.current !== newest) list.current?.scrollTo({ top: list.current.scrollHeight })
    seen.current = newest
  }, [newest])

  return (
    <div className="todos">
      <header>
        <PanelTitle title={isAlone ? 'Connect your AI' : 'Your AI'} topic="ai" />
      </header>
      {isAlone && <Connect name={name} />}
      {!demo && state.presence === 'quiet' && <WakeUp />}

      <div ref={list} className="todos-list">
        {isEmpty && !isAlone && <Beginning session={session} state={state} />}

        {answered.length + loose.length > 0 && (
          <ol className="todos-answered" aria-label="Answered">
            {answered.map(({ todo, number }) => <Answered key={todo.id} session={session} state={state} todo={todo} number={number} />)}
            {loose.map(decision => <Loose key={decision.name} session={session} state={state} decision={decision} />)}
          </ol>
        )}

        {settled.length > 0 && <Settled todos={settled} />}

        {inactive.length > 0 && <Inactive session={session} todos={inactive} />}

        {working.length > 0 && (
          <ol className="todos-working" aria-label="Working">
            {working.map(({ todo, number }) => <Working key={todo.id} session={session} state={state} todo={todo} number={number} />)}
          </ol>
        )}
      </div>

      {talk.at === 'placing' ? <p className="todos-placing">Click the spot in the model.</p>
        : talk.at !== 'spot' && talk.at !== 'product' && <Compose session={session} state={state} demo={demo} />}
    </div>
  )
}

function Compose({ session, state, demo }: { session: Session, state: SessionState, demo: boolean }) {
  const { talk } = state
  const piece = pointedAt(state)
  const open = state.todos.find(({ id }) => id === openTodoIn(state))

  const loose = looseIn(state).find(({ name }) => talk.at === 'decision' && name === talk.name)

  const close = <button type="button" onClick={session.closeTodo} aria-label="Write a new to-do instead"><X size={12} /></button>

  if (open) return <AnswerBox session={session} state={state} todo={open} decisions={decisionsOf(open, state)} demo={demo} close={close} />
  if (loose) return <AnswerBox session={session} state={state} todo={null} decisions={[loose]} demo={demo} close={close} />
  if (demo) return <DemoReply />

  if (talk.at === 'piece') return (
    <Composer
      session={session}
      state={state}
      about={<><span>New piece for the Library</span><button type="button" onClick={session.closeTodo} aria-label="Not a new piece"><X size={12} /></button></>}
      placeholder="Describe it, paste a link or drop a photo"
      onPin={session.startTodo}
      onCancel={session.closeTodo}
    />
  )

  if (talk.at === 'finish') return (
    <Composer
      session={session}
      state={state}
      about={<><span>{talk.on === 'walls' ? 'New finish for the walls' : 'New finish for the floors'}</span><button type="button" onClick={session.closeTodo} aria-label="Not a new finish"><X size={12} /></button></>}
      placeholder={`${talk.on === 'walls' ? 'Paint, wallpaper, tiles or panels' : 'Wood, tiles, stone or concrete'}. Name it, paste a link or drop a photo`}
      onPin={session.startTodo}
      onCancel={session.closeTodo}
    />
  )

  return (
    <Composer
      session={session}
      state={state}
      about={piece && <><span>On {piece.name}</span><button type="button" onClick={session.clearSelection} aria-label="Not about this piece"><X size={12} /></button></>}
      placeholder="What should your AI do?"
      onPin={session.startTodo}
      onCancel={session.closeTodo}
    />
  )
}

type ItemProps = { session: Session, state: SessionState, todo: Todo, number: number }

function useAccordion({ session, state, todo }: ItemProps) {
  const isOpen = openTodoIn(state) === todo.id
  const item = useRef<HTMLLIElement>(null)

  useEffect(() => {
    if (!isOpen) return
    const showEnd = new ResizeObserver(() => item.current?.lastElementChild?.scrollIntoView({ block: 'nearest' }))
    showEnd.observe(item.current!)
    return () => showEnd.disconnect()
  }, [isOpen])

  return { isOpen, item, title: isOpen ? todo.pin?.object ?? 'Chat' : askedIn(todo), toggle: () => isOpen ? session.closeTodo() : session.goToTodo(todo) }
}

function Answered(props: ItemProps) {
  const { session, state, todo, number } = props
  const { isOpen, item, title, toggle } = useAccordion(props)
  const decisions = decisionsOf(todo, state)

  return (
    <li ref={item} className="answered">
      <button className="todo-asked" aria-expanded={isOpen} onClick={toggle}>
        <span className="plate">{number}</span>
        <span>{title}</span>
        <ChevronDown size={15} />
      </button>

      {isOpen ? <Thread session={session} todo={todo} /> : <div className="todo-answer"><Bubble session={session} todo={todo.id} message={saidLast(todo)} /></div>}

      {!isOpen && (
        <footer>
          {decisions.length > 0
            ? <ChooseButton decisions={decisions} onClick={toggle} />
            : <><SettleButton session={session} state={state} todo={todo} decisions={[]} /><button className="button quiet small" onClick={toggle}><Reply size={14} />Reply</button></>}
        </footer>
      )}
    </li>
  )
}

function Working(props: ItemProps) {
  const { session, state, todo, number } = props
  const { isOpen, item, title, toggle } = useAccordion(props)
  const decisions = decisionsOf(todo, state)

  return (
    <li ref={item} className={todo.state}>
      <button className="todo-asked" aria-expanded={isOpen} onClick={toggle}>
        <span className="plate">{number}</span>
        <span>{title}</span>
        <small>{labels[todo.state]}</small>
      </button>
      <button className="icon-button small" disabled={isSettling(state, todo, decisions)} onClick={() => settle(session, todo, decisions)} data-tip="Mark as done" data-tip-side="end" aria-label={`Mark to-do ${number} as done`}>
        <Check size={15} />
      </button>

      {!isOpen && todo.doing && <p className="todo-doing" role="status">{todo.doing}</p>}
      {isOpen && <Thread session={session} todo={todo} />}
    </li>
  )
}

function Loose({ session, state: { talk }, decision }: { session: Session, state: SessionState, decision: Decision }) {
  const isOpen = talk.at === 'decision' && talk.name === decision.name

  return (
    <li>
      <h3>{decision.name} <small>Not part of a to-do</small></h3>
      {!isOpen && <footer><ChooseButton decisions={[decision]} onClick={() => session.openDecision(decision.name)} /></footer>}
    </li>
  )
}

function ChooseButton({ decisions, onClick }: { decisions: Decision[], onClick: () => void }) {
  return (
    <>
      <button className="button primary small" onClick={onClick}>Choose</button>
      <small>{decisions.map(({ options }) => options.join(' / ')).join(', ')}</small>
    </>
  )
}

function Settled({ todos }: { todos: Todo[] }) {
  return (
    <details className="todos-settled">
      <summary>{todos.length} done<ChevronDown size={15} /></summary>
      <ul aria-label="Done">
        {todos.map(todo => (
          <li key={todo.id}>
            <Check size={14} strokeWidth={2.5} />
            <span>{askedIn(todo)}</span>
            {todo.kept && <strong>{todo.kept}</strong>}
          </li>
        ))}
      </ul>
    </details>
  )
}

function Inactive({ session, todos }: { session: Session, todos: Todo[] }) {
  return (
    <section className="todos-inactive" aria-label="Inactive">
      <h3>Inactive</h3>
      <p>These weren’t written in this browser, so your AI ignores them. Read one before you turn it on: your AI does what it says.</p>
      <ul>
        {todos.map(todo => (
          <li key={todo.id}>
            {todo.pin?.object && <small>On {todo.pin.object}</small>}
            {todo.messages.map(message => <p key={message.file}>{message.text}</p>)}
            <footer>
              <button className="button secondary small" onClick={() => orSay(session.reactivateTodo(todo))}><RotateCcw size={13} />Turn on</button>
              <button className="button quiet small" onClick={() => orSay(session.deleteTodo(todo.id))}><Trash2 size={13} />Delete</button>
            </footer>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Connect({ name }: { name: string }) {
  return (
    <section className="connect" aria-label="Connect your AI">
      <ol>
        <li>Open the folder <strong>{name}</strong> in Claude, Codex, Cursor or any AI that can edit files.</li>
        <li>Send it this message:<Prompt text={LISTEN_PROMPT} label="Copy this message" /></li>
      </ol>
      <p role="status">Waiting for your AI…</p>
    </section>
  )
}

function WakeUp() {
  return (
    <section className="connect" aria-label="Wake your AI">
      <p>It may be waiting for your permission in its own app. If it stopped, send it this:</p>
      <Prompt text={LISTEN_PROMPT} label="Copy this message" />
    </section>
  )
}

function Beginning({ session, state }: { session: Session, state: SessionState }) {
  const isUntouched = state.history.length < 2 && !composedIn(state).text

  return (
    <section className="beginning">
      <p>Ask for anything. To point at something, click it in the model first. Your AI answers here, and also gets a picture of what you see.</p>
      {isUntouched && <button className="button primary small" onClick={() => session.write(ROOM_PROMPT)}>Start with my own room</button>}
    </section>
  )
}
