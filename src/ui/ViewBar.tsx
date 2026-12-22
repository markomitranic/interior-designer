import { Box, Map } from 'lucide-react'
import type { Session, SessionState } from '../session/session'
import type { WallMode } from '../viewer/viewer'
import { FloorIcon, wallIcons } from './ViewIcons'
import './ViewBar.css'

const levelNames = ['Ground', '1st', '2nd', '3rd']
const defaultName = (level: number) => level < 0 ? `Basement ${-level}` : levelNames[level] ?? `${level}th`

const wallModes: { mode: WallMode, label: string }[] = [
  { mode: 'down', label: 'Walls down' },
  { mode: 'cutaway', label: 'Cut the walls facing you' },
  { mode: 'up', label: 'Walls up' },
  { mode: 'roof', label: 'Outside, with the roof on' },
]

export function ViewBar({ session, state }: { session: Session, state: SessionState }) {
  return (
    <nav className="view-bar" aria-label="View">
      <div className="camera-switch glass" role="group" aria-label="Camera">
        <button aria-pressed={state.view === '2d'} onClick={() => session.setView('2d')} title="From straight above  V">
          <Map size={17} />
          2D
        </button>
        <button aria-pressed={state.view === '3d'} onClick={() => session.setView('3d')} title="In perspective  V">
          <Box size={17} />
          3D
        </button>
      </div>

      {state.levels.length > 1 && (
        <div className="view-tools glass">
          <div className="segmented" role="group" aria-label="Floor">
            {state.levels.map((level, index) => (
              <button key={level} aria-pressed={state.level === level} onClick={() => session.setLevel(level)}>
                <FloorIcon index={index} count={state.levels.length} />
                {state.levelNames[level] ?? defaultName(level)}
              </button>
            ))}
          </div>
        </div>
      )}

      {state.view === '3d' && !state.inside && (
        <div className="view-tools glass">
          <div className="segmented" role="group" aria-label="Walls">
            {wallModes.map(({ mode, label }) => (
              <button key={mode} aria-pressed={state.walls === mode} onClick={() => session.setWalls(mode)} title={`${label}  C`} aria-label={label}>
                {wallIcons[mode]}
              </button>
            ))}
          </div>
        </div>
      )}
    </nav>
  )
}
