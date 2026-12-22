import { Camera, CircleHelp, LibraryBig, ListTodo, Split } from 'lucide-react'
import { useEffect } from 'react'
import type { Panel, Session, SessionState } from '../session/session'
import { CameraPanel } from './CameraPanel'
import { Decisions } from './Decisions'
import { Help } from './Help'
import { Library } from './Library'
import { Todos } from './Todos'
import './Sidebar.css'

type Props = { session: Session, state: SessionState, name: string, showingHistory: boolean, toggleHistory: () => void }

export function Sidebar({ session, state, name, showingHistory, toggleHistory }: Props) {
  const { panel, sidebarOpen: open, decisions, todos } = state
  const undecided = decisions.length

  useEffect(() => {
    if (panel === 'decide' && !undecided) session.setPanel('library')
  }, [session, panel, undecided])

  const tab = (to: Panel, tip: string) => ({
    'aria-pressed': panel === to,
    'aria-expanded': panel === to && open,
    onClick: () => session.pickTab(to),
    title: panel === to ? `${open ? 'Hide' : 'Show'}  B` : tip,
  })

  return (
    <aside className={`sidebar ${panel} ${open ? 'open' : ''}`} aria-label="Sidebar" data-testid="sidebar">
      <nav className="tabs" aria-label="Panels">
        <button {...tab('library', 'Every piece of furniture, in the model or not')}>
          <LibraryBig size={15} />
          Library
        </button>
        <button {...tab('camera', 'Save a picture, and set the lens and the light')}>
          <Camera size={15} />
          Camera
        </button>
        <button {...tab('todo', 'What your AI should do next')}>
          <ListTodo size={15} />
          To-dos
          {todos.length > 0 && <span className="plate tab-count" aria-hidden="true">{todos.length}</span>}
        </button>
        {undecided > 0 && (
          <button {...tab('decide', 'Compare the options that are still open')}>
            <Split size={15} />
            Decisions
            <span className="plate tab-count" aria-hidden="true">{undecided}</span>
          </button>
        )}
      </nav>

      <div className="tabs last">
        <button {...tab('help', 'How it works, shortcuts and history  ?')}>
          <CircleHelp size={15} />
          Help
        </button>
      </div>

      <div className="sidebar-inside glass" inert={!open}>
        {panel === 'library' && <Library session={session} state={state} />}
        {panel === 'camera' && <CameraPanel session={session} state={state} name={name} />}
        {panel === 'todo' && <Todos session={session} state={state} />}
        {panel === 'decide' && <Decisions session={session} state={state} />}
        {panel === 'help' && <Help state={state} name={name} showingHistory={showingHistory} toggleHistory={toggleHistory} />}
      </div>
    </aside>
  )
}
