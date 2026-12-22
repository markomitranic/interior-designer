import { Maximize, Moon, RotateCcw, Sun, SunMoon } from 'lucide-react'
import type { Session, SessionState } from '../session/session'
import type { Daylight } from '../viewer/viewer'
import { Keys } from './Keys'
import { SavePicture } from './SavePicture'
import { Slider, type Mark } from './Slider'
import './Explore.css'

const daylights: { daylight: Daylight, label: string, tip: string, Icon: typeof Sun }[] = [
  { daylight: 'auto', label: 'Auto', tip: 'Follows your system  L', Icon: SunMoon },
  { daylight: 'day', label: 'Day', tip: 'Day  L', Icon: Sun },
  { daylight: 'evening', label: 'Evening', tip: 'Evening  L', Icon: Moon },
]

const lenses: Mark[] = [
  { at: 50, name: 'Nifty 50' },
  { at: 90, name: 'First person shooter' },
  { at: 105, name: 'Best' },
  { at: 120, name: 'Spaced out' },
]

const moving = [
  ['Click', 'Walk around'],
  ['Esc', 'Cursor back'],
  ['Drag', 'Look around'],
  ['Scroll', 'Zoom out'],
  ['Space Shift', 'Up and down'],
]

export function Explore({ session, state, name }: { session: Session, state: SessionState, name: string }) {
  return (
    <div className="explore-panel">
      <SavePicture session={session} name={name} disabled={!state.updatedAt} />
      <small>A photo of this view, in a minute</small>

      {state.view === '3d' && (
        <Slider label="Field of view" value={state.fieldOfView} shown={`${state.fieldOfView}°`} min={40} max={120} step={1} marks={lenses} onInput={session.setFieldOfView} />
      )}

      <div className="explore-light">
        <span>Light</span>
        <div className="segmented" role="group" aria-label="Light">
          {daylights.map(({ daylight, label, tip, Icon }) => (
            <button key={daylight} aria-pressed={state.daylight === daylight} onClick={() => session.setDaylight(daylight)} title={tip}>
              <Icon size={15} />
              {label}
            </button>
          ))}
        </div>
      </div>

      <footer>
        <button className="button secondary small" onClick={session.viewer.frame} title="Show everything  F">
          <Maximize size={14} />
          Show all
        </button>
        <button className="button secondary small" onClick={session.resetCamera} title="Reset camera  R">
          <RotateCcw size={14} />
          Reset
        </button>
      </footer>

      <Keys rows={moving} />
    </div>
  )
}
