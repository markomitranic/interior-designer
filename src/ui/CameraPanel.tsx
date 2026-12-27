import { Maximize, RotateCcw } from 'lucide-react'
import type { Session, SessionState } from '../session/session'
import { PanelTitle } from './About'
import { Light, Seasons, TimeOfDay, Weathers } from './Light'
import { RenderToPhoto } from './MakePhoto'
import { QualitySlider } from './QualitySlider'
import { SavePicture } from './SavePicture'
import { Slider, type Mark } from './Slider'
import './CameraPanel.css'

const lenses: Mark[] = [
  { at: 50, name: 'Nifty 50' },
  { at: 90, name: 'First person shooter' },
  { at: 105, name: 'Best' },
  { at: 120, name: 'Spaced out' },
]

export function CameraPanel({ session, state, name }: { session: Session, state: SessionState, name: string }) {
  return (
    <div className="camera-panel">
      <PanelTitle title="Camera" topic="camera" />
      <section className="camera-export" aria-label="Pictures">
        <RenderToPhoto />
        <p>Export a picture of your room, and Gemini, ChatGPT or any other AI can make it photorealistic.</p>
      </section>
      <SavePicture session={session} name={name} disabled={!state.updatedAt} />

      {!state.flat && (
        <Slider label="Field of view" value={state.fieldOfView} shown={`${state.fieldOfView}°`} min={40} max={120} step={1} marks={lenses} onInput={session.setFieldOfView} />
      )}

      <div className="camera-light">
        <span>Light</span>
        <Light session={session} state={state} shortcut="L" />
        <Seasons session={session} state={state} />
        <Weathers session={session} state={state} />
        <TimeOfDay session={session} state={state} />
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

      <QualitySlider session={session} state={state} />
    </div>
  )
}
