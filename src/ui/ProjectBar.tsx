import { ArrowLeftRight } from 'lucide-react'
import type { Presence, Session, SessionState } from '../session/session'
import './ProjectBar.css'

type Props = { session: Session, state: SessionState, name: string, demo: boolean, onLeave: () => void }

const presences: Record<Presence, string> = {
  listening: 'Your AI is listening',
  working: 'Your AI is working',
  quiet: 'Your AI has gone quiet',
  away: 'Connect your AI',
}

const phaseOf = ({ error, isEditing, updatedAt, preview }: SessionState) =>
  error && !isEditing ? { kind: 'error', label: 'Error in the model' }
  : !updatedAt ? { kind: 'loading', label: 'Loading' }
  : preview ? { kind: 'older', label: 'Viewing an older version' }
  : null

export function ProjectBar({ session, state, name, demo, onLeave }: Props) {
  const phase = phaseOf(state)

  return (
    <header className="project-bar glass">
      <button onClick={onLeave} aria-label="Switch project">
        <img src="/favicon.svg" alt="" width={22} height={22} />
        <strong title={name}>{name}</strong>
        <span className="switch">
          <ArrowLeftRight size={15} />
        </span>
      </button>
      {phase ? <span className={`status ${phase.kind}`} data-testid="status"><i className="dot" />{phase.label}</span>
        : !demo && (
          <button className={`status ${state.presence}`} data-testid="status" onClick={session.showTodos} title="Talk to your AI">
            <i className="dot" />
            {presences[state.presence]}
          </button>
        )}
    </header>
  )
}
