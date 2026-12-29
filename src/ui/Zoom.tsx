import { Eye } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Session } from '../session/session'
import { FARTHEST } from '../viewer/viewer'
import { useStirring } from './useStirring'
import { Wheel, type Mark, type Switch } from './Wheel'

const ENGRAVED = [1, 2, 3, 5, 8, 12, 20, 35, 60, 100]
const NOTCHES = Array.from({ length: 40 }, (_, index) => (index + 1) / 40)
const LENGTH = 480
const NEAREST = 0.5
const NOTCH = 1.25

const shareOf = (distance: number) => Math.log1p(distance) / Math.log1p(FARTHEST)
const distanceAt = (share: number) => Math.expm1(share * Math.log1p(FARTHEST))
const metres = (distance: number) => `${distance && distance < 10 ? distance.toFixed(1) : Math.round(distance)} m`

type Props = { session: Session, other?: Switch, onGrab: () => void, onLetGo: () => void }

export function Zoom({ session, other, onGrab, onLetGo }: Props) {
  const [distance, setDistance] = useState(session.viewer.distance)
  const zooming = useStirring(session.viewer.onZoom)
  const share = shareOf(distance)
  const turned = useRef(share)

  useEffect(() => session.viewer.onCameraChange(() => setDistance(session.viewer.distance())), [session])

  const up = (at: number) => (at - share) * LENGTH
  const marks: Mark[] = [
    { key: 'eyes', up: up(0), kind: 'eye', engraved: <Eye size={14} strokeWidth={2.4} /> },
    ...NOTCHES.map(at => ({ key: `notch ${at}`, up: up(at) })),
    ...ENGRAVED.map(at => ({ key: `${at} m`, up: up(shareOf(at)), kind: 'stop' as const, engraved: at })),
  ]

  function turn(pixels: number) {
    turned.current = Math.min(1, Math.max(0, turned.current + pixels / LENGTH))
    session.viewer.setDistance(distanceAt(turned.current))
  }

  return (
    <Wheel
      className="zoom"
      name="Camera Distance"
      other={other}
      stirring={zooming}
      value={metres(distance)}
      marks={marks}
      onGrab={() => {
        turned.current = share
        onGrab()
      }}
      onTurn={turn}
      onLetGo={onLetGo}
      onScroll={({ deltaY }) => session.viewer.setDistance(Math.max(distance, NEAREST) * NOTCH ** (deltaY / 100))}
      input={{
        'aria-label': 'Zoom',
        'aria-valuetext': metres(distance),
        value: share,
        min: 0,
        max: 1,
        step: 0.01,
        onChange: event => session.viewer.setDistance(distanceAt(event.target.valueAsNumber)),
      }}
    />
  )
}
