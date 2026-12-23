import type { Session, SessionState } from '../session/session'
import { FloorIcon } from './ViewIcons'
import './ViewBar.css'

const levelNames = ['Ground', '1st', '2nd', '3rd']
const defaultName = (level: number) => level < 0 ? `Basement ${-level}` : levelNames[level] ?? `${level}th`

export function ViewBar({ session, state }: { session: Session, state: SessionState }) {
  if (state.levels.length < 2) return null

  return (
    <nav className="view-bar glass" aria-label="View">
      <div className="segmented" role="group" aria-label="Floor">
        {state.levels.map((level, index) => (
          <button key={level} aria-pressed={state.level === level} onClick={() => session.setLevel(level)}>
            <FloorIcon index={index} count={state.levels.length} />
            {state.levelNames[level] ?? defaultName(level)}
          </button>
        )).reverse()}
      </div>
    </nav>
  )
}
