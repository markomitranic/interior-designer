import { useEffect, useState, type CSSProperties } from 'react'
import type { Session } from '../session/session'
import { EYES, TALL } from '../viewer/viewer'
import './Height.css'

const TOP = 300
const EVERY = 25
const NEAR = 32

const marks = Array.from({ length: TOP / EVERY + 1 }, (_, index) => TOP - index * EVERY)

export function Height({ session }: { session: Session }) {
  const [height, setHeight] = useState(() => Math.round(session.viewer.height() * 100))
  const placed = Math.min(TOP, Math.max(0, height))

  useEffect(() => session.viewer.onCameraChange(() => setHeight(Math.round(session.viewer.height() * 100))), [session])

  return (
    <div className="height" title="Double-click for 175 cm">
      {marks.map(mark => (
        <i key={mark} className={mark === TALL * 100 ? 'eye' : undefined} style={{ '--near': Math.exp(-(((mark - placed) / NEAR) ** 2)) } as CSSProperties} />
      ))}
      <output style={{ top: `${(1 - placed / TOP) * 100}%` }}>{height} cm tall<small>eyes at {Math.round(height * EYES)} cm</small></output>
      <input
        type="range"
        aria-label="Your height"
        value={placed}
        min={0}
        max={TOP}
        step={5}
        onChange={event => session.viewer.setHeight(event.target.valueAsNumber / 100)}
        onDoubleClick={() => session.viewer.setHeight(TALL)}
        onPointerUp={event => event.currentTarget.blur()}
      />
    </div>
  )
}
