import { Camera, CircleHelp, LibraryBig, MessagesSquare, PaintRoller } from 'lucide-react'
import { looseIn, type Panel, type Session, type SessionState } from '../session/session'
import { activeIn } from '../studio/todos'
import { CameraPanel } from './CameraPanel'
import { Finishes } from './Finishes'
import { Help } from './Help'
import { Library } from './Library'
import { Todos } from './Todos'
import './Sidebar.css'

type Props = { session: Session, state: SessionState, name: string, demo: boolean, showingHistory: boolean, toggleHistory: () => void }

export function Sidebar({ session, state, name, demo, showingHistory, toggleHistory }: Props) {
  const { panel, sidebarOpen: open } = state
  const todos = activeIn(state.todos)
  const unsettled = todos.filter(todo => todo.state === 'answered').length + looseIn(state).length

  const tab = (to: Panel, tip: string) => ({
    'aria-pressed': panel === to,
    'aria-expanded': panel === to && open,
    onClick: () => session.pickTab(to),
    title: panel === to ? `${open ? 'Hide' : 'Show'}  B` : tip,
  })

  return (
    <aside className={`sidebar ${panel} ${open ? 'open' : ''}`} aria-label="Sidebar" data-testid="sidebar">
      <nav className="tabs" aria-label="Panels">
        <button {...tab('todo', unsettled ? `${unsettled} waiting for you` : 'Ask your AI for something')}>
          <MessagesSquare size={15} />
          Your AI
          {(unsettled || todos.length) > 0 && <span className={`plate tab-count ${unsettled ? 'answered' : ''}`} aria-hidden="true">{unsettled || todos.length}</span>}
        </button>
        <button {...tab('library', 'Every piece of furniture, in the model or not')}>
          <LibraryBig size={15} />
          Library
        </button>
        <button {...tab('finishes', 'Paint, tiles and floors to try in the model')}>
          <PaintRoller size={15} />
          Walls &amp; floors
        </button>
        <button {...tab('camera', 'Save a picture, and set the lens and the light')}>
          <Camera size={15} />
          Camera
        </button>
      </nav>

      <div className="tabs last">
        <button {...tab('help', 'How it works, shortcuts and history  ?')}>
          <CircleHelp size={15} />
          Help
        </button>
      </div>

      <div className="sidebar-inside glass" inert={!open}>
        {panel === 'library' && <Library session={session} state={state} />}
        {panel === 'finishes' && <Finishes session={session} state={state} />}
        {panel === 'camera' && <CameraPanel session={session} state={state} name={name} />}
        {panel === 'todo' && <Todos session={session} state={state} name={name} demo={demo} />}
        {panel === 'help' && <Help state={state} showingHistory={showingHistory} toggleHistory={toggleHistory} />}
      </div>
    </aside>
  )
}
