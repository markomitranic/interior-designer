import { CircleHelp, History, MessageSquarePlus } from 'lucide-react'
import type { Session, SessionState } from '../session/session'
import { SavePicture } from './SavePicture'
import type { Panel } from './Workspace'
import './ActionBar.css'

type Props = {
  session: Session
  state: SessionState
  name: string
  panel: Panel
  toggle: (panel: Panel) => void
}

export function ActionBar({ session, state, name, panel, toggle }: Props) {
  return (
    <nav className="action-bar glass" aria-label="Tools">
      <SavePicture session={session} name={name} disabled={!state.updatedAt} />
      <button className="icon-button" aria-pressed={state.placing} onClick={state.placing ? session.cancelNote : session.startNote} data-tip="Pin a note  N" data-tip-side="up" aria-label="Pin a note">
        <MessageSquarePlus size={18} />
      </button>
      <button className="icon-button" aria-pressed={panel === 'history'} onClick={() => toggle('history')} data-tip="History  H" data-tip-side="up" aria-label="History">
        <History size={18} />
        {state.history.length > 0 && <span className="count">{state.history.length}</span>}
      </button>
      <button className="icon-button" aria-pressed={panel === 'help'} onClick={() => toggle('help')} data-tip="How it works  ?" data-tip-side="up" aria-label="How it works">
        <CircleHelp size={18} />
      </button>
    </nav>
  )
}
