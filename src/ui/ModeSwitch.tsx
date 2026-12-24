import { Eye, Pencil } from 'lucide-react'
import type { Session, SessionState } from '../session/session'
import './ModeSwitch.css'

export function ModeSwitch({ session, state: { mode, updatedAt } }: { session: Session, state: SessionState }) {
  return (
    <div className="mode-switch glass" role="group" aria-label="Mode" onContextMenu={event => event.preventDefault()}>
      <button className="mode" aria-pressed={mode === 'edit'} onClick={() => session.setMode('edit')}>
        <Pencil size={18} />
        Edit
      </button>
      <button className="mode" aria-pressed={mode === 'view'} disabled={!updatedAt} onClick={() => session.setMode('view')} title="Walk around without changing anything  Right-click or P">
        <Eye size={19} />
        View
      </button>
    </div>
  )
}
