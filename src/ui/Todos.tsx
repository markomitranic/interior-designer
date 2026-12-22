import { ArrowLeft, Check, Copy, MapPinPlus, RotateCcw, Trash2, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { openTodoIn, pointedAt, type Presence, type Session, type SessionState } from '../session/session'
import type { Todo, TodoState } from '../studio/todos'
import { Composer } from './Composer'
import { LISTEN_PROMPT } from './prompts'
import { summary, Thread } from './Thread'
import { ago } from './time'
import { toast } from './toast'
import './Todos.css'

export const activeIn = (todos: Todo[]) => todos.filter(({ state }) => state !== 'inactive')

export const labels: Record<TodoState, string> = { waiting: 'Waiting', working: 'Working on it', answered: 'Answered', inactive: 'Inactive', done: 'Done' }

async function orSay(trying: Promise<string | null>) {
  const problem = await trying
  if (problem) toast(problem, { failed: true })
}

export async function completeTodo(session: Session, id: string) {
  const problem = await session.completeTodo(id)
  if (problem) return toast(problem, { failed: true })

  toast('To-do done', { action: { label: 'Undo', run: () => orSay(session.reopenTodo(id)) } })
}

export function useAnswers(session: Session, state: SessionState) {
  const { todos } = state
  const open = openTodoIn(state)
  const seen = useRef<Map<string, TodoState>>(new Map())

  useEffect(() => {
    const active = activeIn(todos)
    const answered = active.find(({ id, state }) => state === 'answered' && id !== open && ['waiting', 'working'].includes(seen.current.get(id) ?? ''))
    seen.current = new Map(todos.map(({ id, state }) => [id, state]))
    if (!answered) return

    toast(`Your AI answered to-do ${active.indexOf(answered) + 1}`, { action: { label: 'Open', run: () => session.showTodo(answered) } })
  }, [session, todos, open])
}

export function Todos({ session, state }: { session: Session, state: SessionState }) {
  const { todos, talk } = state
  const piece = pointedAt(state)
  const active = activeIn(todos)
  const inactive = todos.filter(({ state }) => state === 'inactive')
  const open = active.find(({ id }) => id === openTodoIn(state))

  if (open) return (
    <div className="todos">
      <header>
        <button className="icon-button small" onClick={session.closeTodo} aria-label="Back to all to-dos"><ArrowLeft size={16} /></button>
        <span className="plate">{active.indexOf(open) + 1}</span>
        <h2 title={open.pin?.object ?? undefined}>{open.pin?.object ?? 'Chat'}</h2>
        <button className="icon-button small" onClick={() => completeTodo(session, open.id)} data-tip="Mark as done" data-tip-side="end" aria-label="Mark as done"><Check size={16} /></button>
      </header>
      <Status presence={state.presence} />
      <Thread session={session} state={state} todo={open} onClose={session.closeTodo} />
    </div>
  )

  const about = talk.at === 'piece'
    ? <>New piece for the Library <button type="button" onClick={session.closeTodo} aria-label="Not a new piece"><X size={12} /></button></>
    : piece
      ? <>On {piece.name} <button type="button" onClick={session.clearSelection} aria-label="Not about this piece"><X size={12} /></button></>
      : null

  return (
    <div className="todos">
      <header><h2>To-dos</h2></header>
      <Status presence={state.presence} />

      <div className="todos-list">
        {todos.length === 0 && <p>Ask for anything. To point at something, click it in the model and press <MapPinPlus size={14} aria-label="Add a to-do here" />. Your AI starts when you send it, answers here, and also gets a picture of what you see.</p>}

        <ol aria-label="To-dos">
          {active.map((todo, index) => (
            <li key={todo.id} className={todo.state}>
              <button className="todo-row" onClick={() => session.goToTodo(todo)}>
                <span className="plate">{index + 1}</span>
                <span className="todo-text">
                  <span>{summary(todo.messages.findLast(({ author }) => author === 'you') ?? todo.messages[0])}</span>
                  <small><b>{labels[todo.state]}</b>{[todo.pin?.object, ago(todo.messages.at(-1)!.sentAt)].filter(Boolean).map(part => ` · ${part}`)}</small>
                </span>
              </button>
              <button className="icon-button small" onClick={() => completeTodo(session, todo.id)} data-tip="Mark as done" data-tip-side="end" aria-label={`Mark to-do ${index + 1} as done`}>
                <Check size={16} />
              </button>
            </li>
          ))}
        </ol>

        {inactive.length > 0 && <Inactive session={session} todos={inactive} />}
      </div>

      {(talk.at === 'list' || talk.at === 'piece') && (
        <Composer
          session={session}
          state={state}
          about={about}
          placeholder={talk.at === 'piece' ? 'Describe it, paste a link or drop a photo' : 'What should your AI do?'}
          onPin={session.startTodo}
          onCancel={session.closeTodo}
        />
      )}
      {talk.at === 'placing' && <p className="todos-placing">Click the spot in the model.</p>}
    </div>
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

const statuses: Record<Presence, string> = {
  listening: 'Your AI is listening',
  working: 'Your AI is working',
  quiet: 'Your AI has gone quiet. It may be waiting for your permission in its own app. If it stopped, send it this:',
  away: 'No AI is listening. Open this folder in your AI and send it this:',
}

function Status({ presence }: { presence: Presence }) {
  async function copy() {
    await navigator.clipboard.writeText(LISTEN_PROMPT)
    toast('Prompt copied')
  }

  return (
    <div className={`todos-status ${presence}`} role="status">
      <span>{statuses[presence]}</span>
      {(presence === 'away' || presence === 'quiet') && <button className="listen-prompt" onClick={copy} title="Copy the prompt">{LISTEN_PROMPT}<Copy size={13} /></button>}
    </div>
  )
}
