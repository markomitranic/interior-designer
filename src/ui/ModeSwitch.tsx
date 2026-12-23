import { ChevronDown, Eye, Pencil } from 'lucide-react'
import type { Session, SessionState } from '../session/session'
import type { WallMode } from '../viewer/viewer'
import { wallIcons } from './ViewIcons'
import './ModeSwitch.css'

const wallModes: { wall: WallMode, label: string }[] = [
  { wall: 'down', label: 'Walls down' },
  { wall: 'cutaway', label: 'Dollhouse' },
  { wall: 'up', label: 'Walls up' },
  { wall: 'roof', label: 'Outside, with the roof on' },
]

export function ModeSwitch({ session, state: { mode, updatedAt, walls } }: { session: Session, state: SessionState }) {
  return (
    <div className="mode-switch glass" role="group" aria-label="Mode" onContextMenu={event => event.preventDefault()}>
      <div className="mode-edit" onPointerLeave={event => event.currentTarget.querySelector<HTMLElement>(':focus')?.blur()}>
        <button className="mode" aria-pressed={mode === 'edit'} onClick={() => session.setMode('edit')}>
          <Pencil size={18} />
          Edit
          <ChevronDown className="mode-more" size={15} strokeWidth={2.5} />
        </button>
        <div className="wall-menu">
          <div role="group" aria-label="Walls">
            {wallModes.map(({ wall, label }) => (
              <button key={wall} aria-pressed={walls === wall} disabled={!updatedAt} onClick={() => session.showWalls(wall)}>
                {wallIcons[wall]}
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
      <button className="mode" aria-pressed={mode === 'view'} disabled={!updatedAt} onClick={() => session.setMode('view')} title="Walk around without changing anything  Right-click or P">
        <Eye size={19} />
        View
      </button>
    </div>
  )
}
