import { Check, ChevronLeft, RotateCcw, Trash2, X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { composedIn, inTodoPanel, looseIn, openTodoIn, waitingIn, type Session, type SessionState } from '../session/session'
import { activeIn, type Todo, type TodoState } from '../studio/todos'
import type { Decision } from '../viewer/viewer'
import { PanelTitle } from './About'
import { AnswerBox, isSettling, settle } from './AnswerBox'
import { Composer } from './Composer'
import { Prompt } from './Prompt'
import { LISTEN_PROMPT, ROOM_PROMPT } from './prompts'
import { DemoReply } from './SaveDemo'
import { summary, Thread } from './Thread'
import { ago } from './time'
import { toast } from './toast'
import './Todos.css'

export const labels: Record<TodoState, string> = { waiting: 'Waiting', working: 'Working', answered: 'Answered', inactive: 'Inactive', done: 'Done' }

export const decisionsOf = ({ id }: Todo, { decisions }: SessionState) => decisions.filter(({ todo }) => todo === id)

const askedIn = ({ messages }: Todo) => summary(messages.find(({ author }) => author === 'you')!)

const saidLast = ({ messages }: Todo) => messages.at(-1)!

function lastLine(todo: Todo) {
  if (todo.state === 'working') return todo.doing || 'Working on it'
  if (todo.state === 'answered') return summary(saidLast(todo))
  return todo.messages.length > 1 ? `You: ${summary(saidLast(todo))}` : labels.waiting
}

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

export function Todos({ session, state, name, demo }: { session: Session, state: SessionState, name: string, demo: boolean }) {
  const { todos, settled, talk } = state
  const list = useRef<HTMLDivElement>(null)
  const threads = activeIn(todos).map((todo, index) => ({ todo, number: index + 1 })).sort((a, b) => saidLast(b.todo).sentAt - saidLast(a.todo).sentAt)
  const inactive = todos.filter(({ state }) => state === 'inactive')
  const loose = looseIn(state)
  const open = todos.find(({ id }) => id === openTodoIn(state))
  const deciding = loose.find(({ name }) => talk.at === 'decision' && name === talk.name)
  const isAlone = !demo && state.presence === 'away'
  const isEmpty = todos.length + settled.length + loose.length === 0
  const newest = todos.at(-1)?.id

  useEffect(() => {
    list.current?.scrollTo({ top: 0 })
  }, [newest])

  return (
    <>
      {open && <Conversation key={open.id} session={session} state={state} todo={open} demo={demo} />}
      {deciding && <Deciding session={session} state={state} decision={deciding} demo={demo} />}

      <div className="todos" hidden={Boolean(open ?? deciding)}>
        <header>
          <PanelTitle title={isAlone ? 'Connect your AI' : 'Your AI'} topic="ai" />
        </header>
        {isAlone && <Connect name={name} />}
        {!demo && state.presence === 'quiet' && <WakeUp />}

        <div ref={list} className="todos-list">
          {isEmpty && !isAlone && <Beginning session={session} state={state} />}

          {threads.length + loose.length > 0 && (
            <ol className="todos-threads" aria-label="To-dos">
              {loose.map(decision => <LooseRow key={decision.name} session={session} decision={decision} />)}
              {threads.map(({ todo, number }) => <Row key={todo.id} session={session} state={state} todo={todo} number={number} />)}
            </ol>
          )}

          {inactive.length > 0 && <Inactive session={session} todos={inactive} />}

          {settled.length > 0 && <Settled todos={settled} />}
        </div>

        {talk.at === 'placing' ? <p className="todos-placing">Click the spot in the model.</p>
          : !open && !deciding && talk.at !== 'spot' && talk.at !== 'product' && <Compose session={session} state={state} demo={demo} />}
      </div>
    </>
  )
}

function Compose({ session, state, demo }: { session: Session, state: SessionState, demo: boolean }) {
  const { talk } = state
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
      placeholder="What should your AI do?"
      onPin={session.startTodo}
      onCancel={session.closeTodo}
    />
  )
}

type RowProps = { session: Session, state: SessionState, todo: Todo, number: number }

function Row({ session, state, todo, number }: RowProps) {
  return (
    <li className={todo.state} data-unread={todo.unread || undefined}>
      <button className="todo-row" onClick={() => session.goToTodo(todo)}>
        <span className="plate">{number}</span>
        <strong>{askedIn(todo)}</strong>
        <small>{ago(saidLast(todo).sentAt)}</small>
        <span className="todo-last">{lastLine(todo)}</span>
      </button>
      {decisionsOf(todo, state).length === 0 && <DoneButton session={session} state={state} todo={todo} label={`Mark to-do ${number} as done`} />}
    </li>
  )
}

function LooseRow({ session, decision: { name, options } }: { session: Session, decision: Decision }) {
  return (
    <li className="answered" data-unread>
      <button className="todo-row" onClick={() => session.openDecision(name)}>
        <span className="plate" aria-hidden="true">?</span>
        <strong>{name}</strong>
        <span className="todo-last">{options.join(' / ')}</span>
      </button>
    </li>
  )
}

function DoneButton({ session, state, todo, label }: Omit<RowProps, 'number'> & { label: string }) {
  const decisions = decisionsOf(todo, state)

  return (
    <button className="icon-button small" disabled={isSettling(state, todo, decisions)} onClick={() => settle(session, todo, decisions)} data-tip="Mark as done" data-tip-side="end" aria-label={label}>
      <Check size={15} />
    </button>
  )
}

function Page({ session, state, title, done, children }: { session: Session, state: SessionState, title: string, done?: ReactNode, children: ReactNode }) {
  const waiting = waitingIn(state)

  return (
    <section className="todos todo-page" aria-label={title}>
      <header>
        <button className="todos-back" onClick={session.leaveTodo} aria-label={waiting ? `Back to all to-dos, ${waiting} waiting for you` : 'Back to all to-dos'}>
          <ChevronLeft size={21} />
          {waiting > 0 && <span>{waiting}</span>}
        </button>
        <h2 title={title}>{title}</h2>
        {done}
      </header>
      {children}
    </section>
  )
}

function Conversation({ session, state, todo, demo }: { session: Session, state: SessionState, todo: Todo, demo: boolean }) {
  const done = todo.state !== 'answered' && <DoneButton session={session} state={state} todo={todo} label="Mark as done" />

  return (
    <Page session={session} state={state} title={todo.pin?.object ?? 'Chat'} done={done}>
      <Thread session={session} todo={todo} />
      <AnswerBox session={session} state={state} todo={todo} decisions={decisionsOf(todo, state)} demo={demo} />
    </Page>
  )
}

function Deciding({ session, state, decision, demo }: { session: Session, state: SessionState, decision: Decision, demo: boolean }) {
  return (
    <Page session={session} state={state} title={decision.name}>
      <p className="todos-placing">Point at an option to see it in the model, and click the one you like.</p>
      <AnswerBox session={session} state={state} todo={null} decisions={[decision]} demo={demo} />
    </Page>
  )
}

function Settled({ todos }: { todos: Todo[] }) {
  return (
    <section className="todos-settled">
      <h3>Done</h3>
      <ul aria-label="Done">
        {todos.map(todo => (
          <li key={todo.id}>
            <Check size={14} strokeWidth={2.5} />
            <span>{askedIn(todo)}</span>
            {todo.kept && <strong>{todo.kept}</strong>}
          </li>
        ))}
      </ul>
    </section>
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
  const isUntouched = state.isNew && !composedIn(state).text

  return (
    <section className="beginning">
      <p>Ask for anything. To point at something, click it in the model first. Your AI answers here, and also gets a picture of what you see.</p>
      {isUntouched && <button className="button primary small" onClick={() => session.write(ROOM_PROMPT)}>Start with my own room</button>}
    </section>
  )
}
