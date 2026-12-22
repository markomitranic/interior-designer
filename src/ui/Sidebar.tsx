import { Footprints, ListTodo, Split, Warehouse } from 'lucide-react'
import { useEffect } from 'react'
import type { Mode, Session, SessionState } from '../session/session'
import { Decisions } from './Decisions'
import { Explore } from './Explore'
import { Storage } from './Storage'
import { Todos } from './Todos'
import './Sidebar.css'

const tabs: { mode: Mode, label: string, tip: string, Icon: typeof Warehouse }[] = [
  { mode: 'plan', label: 'Storage', tip: 'Move, turn, copy and stow the furniture', Icon: Warehouse },
  { mode: 'explore', label: 'Explore', tip: 'Look around and take pictures', Icon: Footprints },
  { mode: 'todo', label: 'To-dos', tip: 'What your AI should do next', Icon: ListTodo },
  { mode: 'decide', label: 'Decisions', tip: 'Compare the options that are still open', Icon: Split },
]

export function Sidebar({ session, state, name }: { session: Session, state: SessionState, name: string }) {
  const { mode, sidebarOpen: open, decisions, todos } = state
  const undecided = decisions.length
  const counts: Partial<Record<Mode, number>> = { todo: todos.length, decide: undecided }

  useEffect(() => {
    if (mode === 'decide' && !undecided) session.setMode('explore')
  }, [session, mode, undecided])

  return (
    <aside className={`sidebar glass ${mode} ${open ? 'open' : ''}`} aria-label="Sidebar" data-testid="sidebar">
      <nav className="tabs" aria-label="Mode">
        {tabs.filter(tab => tab.mode !== 'decide' || undecided).map(({ mode: tab, label, tip, Icon }) => (
          <button key={tab} aria-pressed={mode === tab} aria-expanded={mode === tab && open} onClick={() => session.pickTab(tab)} title={mode === tab ? `${open ? 'Hide' : 'Show'}  B` : tip}>
            <Icon size={15} />
            {label}
            {counts[tab] ? <span className="tab-count" aria-hidden="true">{counts[tab]}</span> : null}
          </button>
        ))}
      </nav>

      <div className="sidebar-inside" inert={!open}>
        {mode === 'plan' && <Storage session={session} state={state} />}
        {mode === 'explore' && <Explore session={session} state={state} name={name} />}
        {mode === 'todo' && <Todos session={session} state={state} />}
        {mode === 'decide' && <Decisions session={session} state={state} />}
      </div>
    </aside>
  )
}
