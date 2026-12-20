import { Maximize, Moon, RotateCcw, Sun } from 'lucide-react'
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

      {state.hasWalls && !state.plan && state.level !== null && (
        <div className="segmented" role="group" aria-label="Walls">
          {wallModes.map(({ mode, label, tip }) => (
            <button key={mode} aria-pressed={state.walls === mode} onClick={() => session.setWalls(mode)} title={tip}>
              {label}
            </button>
          ))}
        </div>
      )}

      <div className="segmented" role="group" aria-label="Camera">
        <button aria-pressed={!state.plan} onClick={() => session.setPlan(false)}>3D</button>
        <button aria-pressed={state.plan} onClick={() => session.setPlan(true)}>Plan</button>
      </div>

      <button
        className="icon-button"
        onClick={() => session.setDaylight(state.daylight === 'day' ? 'evening' : 'day')}
        data-tip={state.daylight === 'day' ? 'Evening  L' : 'Day  L'}
        aria-label={state.daylight === 'day' ? 'Evening' : 'Day'}
      >
        {state.daylight === 'day' ? <Moon size={17} /> : <Sun size={17} />}
      </button>

      <button className="icon-button" onClick={session.viewer.frame} data-tip="Show everything  F" aria-label="Show everything">
        <Maximize size={17} />
      </button>

      <button className="icon-button" onClick={session.viewer.resetCamera} data-tip="Reset camera  R" aria-label="Reset camera">
        <RotateCcw size={17} />
      </button>
    </nav>
  )
}
