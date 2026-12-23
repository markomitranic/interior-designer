import { useEffect, useState, type CSSProperties } from 'react'
import type { Session } from '../session/session'
import { TALL } from '../viewer/viewer'
import { creatureAt } from './heights'
import './Height.css'

const TOP = 300
const EVERY = 25
const NEAR = 32

const marks = Array.from({ length: TOP / EVERY + 1 }, (_, index) => TOP - index * EVERY)

export function Height({ session }: { session: Session }) {
  const [from, setFrom] = useState<number>()
  const [height, setHeight] = useState(0)
  const placed = Math.min(TOP, Math.max(0, height))

  const creature = creatureAt(height)

  useEffect(() => {
    const read = () => setHeight(Math.round(session.viewer.height(from) * 100))
    read()
    return session.viewer.onCameraChange(read)
  }, [session, from])

  return (
    <div className="height" title="Double-click for 175 cm">
      {marks.map(mark => (
        <i key={mark} className={mark === TALL * 100 ? 'eye' : undefined} style={{ '--near': Math.exp(-(((mark - placed) / NEAR) ** 2)) } as CSSProperties} />
      ))}
      <output style={{ top: `${(1 - placed / TOP) * 100}%` }}>
        {height} cm
        {creature && <img src={creature.picture} alt={creature.name} />}
      </output>
      <input
        type="range"
        aria-label="Your height"
        value={placed}
        min={0}
        max={TOP}
        step={5}
        onChange={event => session.viewer.setHeight(event.target.valueAsNumber / 100, from)}
        onDoubleClick={() => session.viewer.setHeight(TALL)}
        onPointerDown={event => {
          event.currentTarget.setPointerCapture(event.pointerId)
          setFrom(session.viewer.level())
        }}
        onLostPointerCapture={event => {
          event.currentTarget.blur()
          setFrom(undefined)
        }}
      />
    </div>
  )
}
