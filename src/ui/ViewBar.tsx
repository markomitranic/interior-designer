import type { Session, SessionState } from '../session/session'
import type { WallMode } from '../viewer/viewer'
import { FloorIcon, wallIcons } from './ViewIcons'
import './ViewBar.css'

const levelNames = ['Ground', '1st', '2nd', '3rd']
const defaultName = (level: number) => level < 0 ? `Basement ${-level}` : levelNames[level] ?? `${level}th`

const wallModes: { wall: WallMode, label: string, hint: string }[] = [
  { wall: 'down', label: 'Walls down', hint: 'Every wall cut low' },
  { wall: 'cutaway', label: 'Dollhouse', hint: 'Only the walls in your way cut low' },
  { wall: 'up', label: 'Walls up', hint: 'Every wall, no roof' },
  { wall: 'roof', label: 'Full', hint: 'The whole house, roof on' },
]

export function ViewBar({ session, state }: { session: Session, state: SessionState }) {
  return (
    <nav className="view-bar glass" aria-label="View">
      {state.levels.length > 1 && (
        <div className="segmented" role="group" aria-label="Floor">
          {state.levels.map((level, index) => (
            <button key={level} aria-pressed={state.level === level} onClick={() => session.setLevel(level)}>
              <FloorIcon index={index} count={state.levels.length} />
              {state.levelNames[level] ?? defaultName(level)}
            </button>
          )).reverse()}
        </div>
      )}
      <div className="wall-modes" role="group" aria-label="Walls">
        {wallModes.map(({ wall, label, hint }) => (
          <span key={wall} className="wall-mode">
            <button aria-label={label} aria-describedby={`tip-${wall}`} aria-pressed={state.walls === wall} disabled={!state.updatedAt || state.flat} onClick={() => session.setWalls(wall)}>
              {wallIcons[wall]}
            </button>
            <span id={`tip-${wall}`} className="wall-tip" role="tooltip">
              <strong>{label}</strong>
              <span>{state.flat ? 'Shows in 3D' : hint}</span>
            </span>
          </span>
        ))}
      </div>
    </nav>
  )
}
