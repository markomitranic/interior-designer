import { CircleHelp, History, MapPinPlus } from 'lucide-react'
import type { Session, SessionState } from '../session/session'
import type { Panel } from './Workspace'
import './ActionBar.css'

type Props = {
  session: Session
  state: SessionState
  panel: Panel
  toggle: (panel: Panel) => void
}

export function ActionBar({ session, state, panel, toggle }: Props) {
  return (
    <nav className="action-bar glass" aria-label="Tools">
      <button className="icon-button" aria-pressed={state.placing} onClick={state.placing ? session.cancelTodo : session.startTodo} data-tip="Add a to-do  N" aria-label="Add a to-do">
        <MapPinPlus size={18} />
      </button>
      <button className="icon-button" aria-pressed={panel === 'history'} onClick={() => toggle('history')} data-tip="History  H" aria-label="History">
        <History size={18} />
        {state.history.length > 0 && <span className="count">{state.history.length}</span>}
      </button>
      <button className="icon-button" aria-pressed={panel === 'help'} onClick={() => toggle('help')} data-tip="How it works  ?" aria-label="How it works">
        <CircleHelp size={18} />
      </button>
    </nav>
  )
}
