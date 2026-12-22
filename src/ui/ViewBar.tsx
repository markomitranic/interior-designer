import type { Session, SessionState } from '../session/session'
import type { WallMode } from '../viewer/viewer'
import './ViewBar.css'

const levelNames = ['Ground', '1st', '2nd', '3rd']
const defaultName = (level: number) => level < 0 ? `Basement ${-level}` : levelNames[level] ?? `${level}th`

const wallModes: { mode: WallMode, label: string, tip: string }[] = [
  { mode: 'up', label: 'Up', tip: 'Walls up' },
  { mode: 'cutaway', label: 'Cutaway', tip: 'Cut the walls facing you' },
  { mode: 'down', label: 'Down', tip: 'All walls down' },
]

export function ViewBar({ session, state }: { session: Session, state: SessionState }) {
  return (
    <nav className="view-bar glass" aria-label="View">
      <div className="segmented" role="group" aria-label="Camera">
        <button aria-pressed={state.view === '2d'} onClick={() => session.setView('2d')} title="From straight above  V">2D</button>
        <button aria-pressed={state.view === '3d'} onClick={() => session.setView('3d')} title="In perspective  V">3D</button>
      </div>

      <div className="segmented" role="group" aria-label="Floor">
        {state.levels.map(level => (
          <button key={level} aria-pressed={state.level === level} onClick={() => session.setLevel(level)}>
            {state.levelNames[level] ?? defaultName(level)}
          </button>
        ))}
        <button aria-pressed={state.level === null} onClick={() => session.setLevel(null)} title="The whole house, roof and all">
          Full
        </button>
      </div>

      {state.hasWalls && state.view === '3d' && state.level !== null && (
        <div className="segmented" role="group" aria-label="Walls">
          {wallModes.map(({ mode, label, tip }) => (
            <button key={mode} aria-pressed={state.walls === mode} onClick={() => session.setWalls(mode)} title={tip}>
              {label}
            </button>
          ))}
        </div>
      )}
    </nav>
  )
}
