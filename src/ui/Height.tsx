import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import type { Session } from '../session/session'
import { TALL } from '../viewer/viewer'
import { held, stopAt, stops } from './heights'
import { useStirring } from './useStirring'
import './Height.css'

const TOP = 300
const LOWEST = 15
const NOTCH = 10
const NOTCHES = 14
const PER_CM = 1.6
const RADIUS = 136
const EDGE = 1.45
const NEAR = 12

function onTheRing(at: number, height: number): CSSProperties | null {
  const angle = (height - at) * PER_CM / RADIUS
  if (Math.abs(angle) > EDGE) return null
  return {
    '--near': Math.exp(-(((at - height) / NEAR) ** 2)),
    transform: `translateY(${Math.sin(angle) * RADIUS}px) scaleY(${Math.cos(angle)})`,
    opacity: Math.cos(angle),
  } as CSSProperties
}

export function Height({ session }: { session: Session }) {
  const [height, setHeight] = useState(0)
  const changing = useStirring(session.viewer.onCameraChange, () => Math.round(session.viewer.height() * 100))
  const turned = useRef<number | null>(null)
  const stop = stopAt(height)
  const middle = Math.round(height / NOTCH)
  const notches = Array.from({ length: NOTCHES * 2 + 1 }, (_, index) => (middle + index - NOTCHES) * NOTCH).filter(at => at >= 0)

  useEffect(() => {
    const read = () => setHeight(Math.round(session.viewer.height() * 100))
    read()
    return session.viewer.onCameraChange(read)
  }, [session])

  function grab(event: PointerEvent<HTMLElement>) {
    event.currentTarget.setPointerCapture(event.pointerId)
    turned.current = height
  }

  function drag(event: PointerEvent<HTMLElement>) {
    if (turned.current === null || !event.movementY) return
    turned.current = Math.min(Math.max(TOP, height), Math.max(LOWEST, turned.current + event.movementY / PER_CM))
    session.viewer.setHeight(held(turned.current) / 100)
  }

  const letGo = () => { turned.current = null }

  return (
    <div className="height" data-changing={changing || undefined}>
      <output>
        {height} cm
        {stop && <img src={stop.picture} alt={stop.name} />}
      </output>
      <div className="height-ring" onPointerDown={grab} onPointerMove={drag} onLostPointerCapture={letGo}>
        <div className="height-stops">
          {stops.map(({ name, height: at, picture }) => {
            const style = onTheRing(at, height)
            return style && <img key={name} src={picture} alt="" draggable={false} style={style} />
          })}
        </div>
        {notches.map(at => {
          const style = onTheRing(at, height)
          return style && <i key={at} style={style} />
        })}
        {stops.map(({ height: at }) => {
          const style = onTheRing(at, height)
          return style && <i key={`stop ${at}`} className={at === TALL * 100 ? 'stop eye' : 'stop'} style={style} />
        })}
      </div>
      <input
        type="range"
        aria-label="Your height"
        value={Math.min(TOP, Math.max(0, height))}
        min={0}
        max={TOP}
        onChange={event => session.viewer.setHeight(event.target.valueAsNumber / 100)}
      />
    </div>
  )
}
