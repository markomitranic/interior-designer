import { CircleHelp, Footprints, ListTodo, Split, Warehouse } from 'lucide-react'
import { useEffect } from 'react'
import type { Mode, Session, SessionState } from '../session/session'
import { Decisions } from './Decisions'
import { Details } from './Details'
import { Explore } from './Explore'
import { Help } from './Help'
import { Storage } from './Storage'
import { Todos } from './Todos'
import './Sidebar.css'

type Props = { session: Session, state: SessionState, name: string, showingHistory: boolean, toggleHistory: () => void }

export function Sidebar({ session, state, name, showingHistory, toggleHistory }: Props) {
  const { mode, sidebarOpen: open, decisions, todos } = state
  const undecided = decisions.length

  useEffect(() => {
    if (mode === 'decide' && !undecided) session.setMode('storage')
  }, [session, mode, undecided])

  const tab = (to: Mode, tip: string) => ({
    'aria-pressed': mode === to,
    'aria-expanded': mode === to && open,
    onClick: () => session.pickTab(to),
    title: mode === to ? `${open ? 'Hide' : 'Show'}  B` : tip,
  })

  return (
    <aside className={`sidebar ${mode} ${open ? 'open' : ''}`} aria-label="Sidebar" data-testid="sidebar">
      <nav className="tabs" aria-label="Mode">
        <button {...tab('explore', 'Look around and take pictures')}>
          <Footprints size={15} />
          Explore
        </button>
        <button {...tab('storage', 'Move, turn, copy and stow the furniture')}>
          <Warehouse size={15} />
          Storage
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
        {mode === 'storage' && <Storage session={session} state={state} />}
        {mode === 'explore' && <Explore session={session} state={state} name={name} />}
        {mode === 'todo' && <Todos session={session} state={state} />}
        {mode === 'decide' && <Decisions session={session} state={state} />}
        {mode === 'help' && <Help state={state} name={name} showingHistory={showingHistory} toggleHistory={toggleHistory} />}
        {mode !== 'explore' && <Details session={session} state={state} />}
      </div>
    </aside>
  )
}
