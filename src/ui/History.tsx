import { RotateCcw, X } from 'lucide-react'
import type { Session, SessionState } from '../session/session'
import type { Snapshot } from '../studio/history'
import { ago, timeOf } from './time'
import './History.css'

type PanelProps = { session: Session, state: SessionState, onClose: () => void }

export function HistoryPanel({ session, state, onClose }: PanelProps) {
  return (
    <section className="history glass" aria-label="History" data-testid="history">
      <header>
        <div>
          <strong>History</strong>
          <span>{state.isEditing ? 'Can’t do this while your AI is making edits to the scene.' : 'Every version that rendered, newest first. Click one to look at it.'}</span>
        </div>
        <button className="icon-button small" onClick={onClose} aria-label="Close history">
          <X size={15} />
        </button>
      </header>

      {state.history.length === 0 ? (
        <p className="history-empty">Versions show up here as your AI changes the model.</p>
      ) : (
        <ol>
          {state.history.map((snapshot, index) => {
            const live = index === 0 && !state.preview
            const viewing = state.preview?.id === snapshot.id || live

            return (
              <li key={snapshot.id}>
                <button
                  className={`version ${viewing ? 'viewing' : ''}`}
                  onClick={() => index === 0 ? session.backToLive() : session.preview(snapshot)}
                  aria-current={viewing}
                  disabled={state.isEditing}
                >
                  {snapshot.thumb ? <img src={snapshot.thumb} alt="" /> : <span className="version-blank" />}
                  <span className="version-time">{index === 0 ? 'Latest' : timeOf(snapshot.createdAt)}</span>
                  <span className="version-ago">{ago(snapshot.createdAt)}</span>
                </button>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}

export function PreviewBanner({ session, snapshot, isEditing }: { session: Session, snapshot: Snapshot, isEditing: boolean }) {
  return (
    <div className="preview-banner glass" role="status">
      <span>Viewing the version from <strong>{timeOf(snapshot.createdAt)}</strong></span>
      <button className="button quiet small" onClick={session.backToLive} disabled={isEditing}>Back to now</button>
      <button className="button primary small" onClick={() => session.restore(snapshot)} disabled={isEditing}>
        <RotateCcw size={14} />
        Restore this version
      </button>
    </div>
  )
}
