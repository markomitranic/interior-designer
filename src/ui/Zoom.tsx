import { Eye } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type WheelEvent as Wheel } from 'react'
import type { Session } from '../session/session'
import { FARTHEST } from '../viewer/viewer'
import { useStirring } from './useStirring'
import './Zoom.css'

const ENGRAVED = [1, 2, 3, 5, 8, 12, 20, 35, 60, 100]
const NOTCHES = Array.from({ length: 41 }, (_, index) => index / 40)
const TURN = 3.6
const EDGE = 1.45
const RADIUS = 136
const DRAG_WIDTH = 480
const NEAR = 0.03
const NEAREST = 0.5
const NOTCH = 1.25

const shareOf = (distance: number) => Math.log1p(distance) / Math.log1p(FARTHEST)
const distanceAt = (share: number) => Math.expm1(share * Math.log1p(FARTHEST))
const metres = (distance: number) => distance < 10 ? distance.toFixed(1) : String(Math.round(distance))

function onTheRing(at: number, share: number): CSSProperties | null {
  const angle = (at - share) * TURN
  if (Math.abs(angle) > EDGE) return null
  return {
    '--near': Math.exp(-(((at - share) / NEAR) ** 2)),
    transform: `translateX(${Math.sin(angle) * RADIUS}px) scaleX(${Math.cos(angle)})`,
    opacity: Math.cos(angle),
  } as CSSProperties
}

export function Zoom({ session, flat }: { session: Session, flat: boolean }) {
  const [distance, setDistance] = useState(session.viewer.distance())
  const zooming = useStirring(session.viewer.onZoom)
  const twist = useRef<number | null>(null)
  const share = shareOf(distance)

  useEffect(() => {
    const read = () => setDistance(session.viewer.distance())
    read()
    return session.viewer.onCameraChange(read)
  }, [session])

  function grab(event: PointerEvent<HTMLElement>) {
    event.currentTarget.setPointerCapture(event.pointerId)
    twist.current = share
  }

  function drag(event: PointerEvent<HTMLElement>) {
    if (twist.current === null) return
    twist.current = Math.min(1, Math.max(0, twist.current - event.movementX / DRAG_WIDTH))
    session.viewer.setDistance(distanceAt(twist.current))
  }

  const letGo = () => { twist.current = null }

  function scroll({ deltaY }: Wheel) {
    session.viewer.setDistance(Math.max(distance, NEAREST) * NOTCH ** (deltaY / 100))
  }

  const eyes = onTheRing(0, share)

  return (
    <div className="zoom" data-zooming={zooming || undefined}>
      <span className="zoom-said" data-first-person={!distance || undefined}>{distance ? `${metres(distance)} m ${flat ? 'up' : 'away'}` : <><Eye size={18} /> First person</>}</span>
      <div className="zoom-ring" onPointerDown={grab} onPointerMove={drag} onLostPointerCapture={letGo} onWheel={scroll}>
        <div className="zoom-numbers">
          {eyes && <span style={eyes}><Eye size={14} strokeWidth={2.4} /></span>}
          {ENGRAVED.map(mark => {
            const style = onTheRing(shareOf(mark), share)
            return style && <span key={mark} style={style}>{mark}</span>
          })}
        </div>
        {NOTCHES.map(at => {
          const style = onTheRing(at, share)
          return style && <i key={at} className={at === 0 ? 'eye' : undefined} style={style} />
        })}
      </div>
      <input
        type="range"
        aria-label="Zoom"
        aria-valuetext={distance ? `${metres(distance)} m away` : 'First person'}
        value={share}
        min={0}
        max={1}
        step={0.01}
        onChange={event => session.viewer.setDistance(distanceAt(event.target.valueAsNumber))}
      />
    </div>
  )
}
