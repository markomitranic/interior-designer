import { Check, MapPinPlus } from 'lucide-react'
import type { Session, SessionState } from '../session/session'
import type { Todo } from '../studio/todos'
import { ago } from './time'
import { toast } from './toast'
import './Todos.css'

export async function completeTodo(session: Session, todo: Todo, index: number) {
  await session.completeTodo(todo.id)
  toast('To-do done', { undo: () => session.reopenTodo(todo, index) })
}

export function Todos({ session, state }: { session: Session, state: SessionState }) {
  return (
    <div className="todos">
      <header>To-dos</header>

      {state.todos.length === 0 && <p>Nothing to do. Point at something and write what should change. Your AI goes through the list with you before it starts.</p>}

      <ol aria-label="To-dos">
        {state.todos.map((todo, index) => (
          <li key={todo.id}>
            <button className="todo-row" aria-pressed={state.todo === todo.id} onClick={() => session.goToTodo(todo)}>
              <span className="todo-number">{index + 1}</span>
              <span className="todo-text">
                {todo.text}
                <small>{[todo.object, ago(Date.parse(todo.createdAt))].filter(Boolean).join(' · ')}</small>
              </span>
            </button>
            <button className="icon-button small" onClick={() => completeTodo(session, todo, index)} data-tip="Mark as done" data-tip-side="end" aria-label={`Mark to-do ${index + 1} as done`}>
              <Check size={16} />
            </button>
          </li>
        ))}
      </ol>

      <footer>
        <button className="button secondary small" onClick={session.startTodo} disabled={state.placing}>
          <MapPinPlus size={15} />
          {state.placing ? 'Click where it goes' : 'Add a to-do'}
          {!state.placing && <kbd>N</kbd>}
        </button>
      </footer>
    </div>
  )
}
