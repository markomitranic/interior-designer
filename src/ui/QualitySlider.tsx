import { useEffect, useState } from 'react'
import type { Session, SessionState } from '../session/session'
import type { Level } from '../viewer/viewer'
import { Slider, type Mark } from './Slider'
import './QualitySlider.css'

const levels: Mark[] = [
  { at: 1, name: 'Minimal' },
  { at: 2, name: 'Balanced' },
  { at: 3, name: 'Advanced' },
]

const softer = (sharpest: number) => devicePixelRatio > sharpest ? 'a softer picture, ' : ''

const changes: Record<Level, () => string> = {
  1: () => `Compared with Balanced: ${softer(1)}no shadows, and mirrors no longer show the room.`,
  2: () => `Compared with Advanced: ${softer(1.5)}rougher shadows in corners and under furniture, and less sharp mirrors.`,
  3: () => 'Everything on: the sharpest picture, sunlight that casts shadows, soft shadows in corners and under furniture, and mirrors that show the room.',
}

export function QualitySlider({ session, state: { quality } }: { session: Session, state: SessionState }) {
  const [chosen, setChosen] = useState(session.viewer.qualityLevel)
  const level = quality ?? chosen

  useEffect(() => session.viewer.onFrame(() => setChosen(session.viewer.qualityLevel())), [session])

  return (
    <section className="quality" aria-label="Quality">
      <Slider label="Quality" value={level} shown={`lv${level}`} min={1} max={3} step={1} marks={levels} nameAll onInput={next => session.setQuality(next as Level)} />
      <p aria-live="polite">{changes[level]()}</p>
      <div className="quality-choice">
        {quality
          ? <>Stays like this until you change it. <button onClick={() => session.setQuality(null)}>Choose for me</button></>
          : 'Chosen for you: it drops a level when moving around stays slow for 10 seconds.'}
      </div>
    </section>
  )
}
