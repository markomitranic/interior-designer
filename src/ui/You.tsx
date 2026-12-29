import type { CSSProperties } from 'react'
import type { Vector3Tuple } from 'three'
import type { Session } from '../session/session'
import { bodyAt } from './heights'
import { useEachFrame, type Point } from './useEachFrame'
import { useStirring } from './useStirring'
import './You.css'

const RING = 0.42
const SIGHT = 1.5
const SIGHT_SPREAD = 0.6
const SMALLEST = 30
const LYING = 0.7
const CORNERS = 32

const path = (points: Point[]) => `M${points.map(({ x, y }) => `${x} ${y}`).join('L')}Z`

export function You({ session }: { session: Session }) {
  const zooming = useStirring(session.viewer.onZoom)
  const walking = useStirring(session.viewer.onCameraChange, () => session.viewer.body().feet.join())

  const drawn = useEachFrame(session, screen => {
    const { feet: [x, y, z], tall, facing } = session.viewer.body()
    const around = (turn: number, reach: number): Vector3Tuple => [x - Math.sin(turn) * reach, y, z - Math.cos(turn) * reach]
    const ring = Array.from({ length: CORNERS }, (_, corner) => screen(around(corner / CORNERS * Math.PI * 2, RING)))
    const sight = Array.from({ length: 9 }, (_, step) => screen(around(facing + (step / 8 - 0.5) * 2 * SIGHT_SPREAD, SIGHT)))
    const feet = screen([x, y, z])
    const head = screen([x, y + tall, z])
    const across = Math.max(...ring.map(({ x }) => x)) - Math.min(...ring.map(({ x }) => x))
    const upright = across / (2 * RING) * tall
    return {
      feet,
      ring: path(ring),
      sight: path([feet, ...sight]),
      ahead: screen(around(facing, SIGHT)),
      height: Math.max(SMALLEST, upright * LYING, feet.y - head.y),
      picture: bodyAt(tall * 100),
      hidden: feet.hidden || head.hidden || ring.some(({ hidden }) => hidden),
      away: session.viewer.distance(),
    }
  })

  if (!drawn || drawn.hidden || !drawn.away) return null
  const { feet, ring, sight, ahead, height, picture, away } = drawn

  return (
    <div className="you-here" data-zooming={zooming || undefined} data-walking={walking || undefined} style={{ '--far': Math.min(1, Math.max(0, (away - 1) / 3)) } as CSSProperties} role="img" aria-label="You are here">
      <svg>
        <radialGradient id="you-sight" gradientUnits="userSpaceOnUse" cx={feet.x} cy={feet.y} r={Math.max(1, Math.hypot(ahead.x - feet.x, ahead.y - feet.y))}>
          <stop stopColor="#fff" stopOpacity="0.75" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <path d={sight} fill="url(#you-sight)" />
        <path className="you-ring" d={ring} />
      </svg>
      <div className="you-body" style={{ transform: `translate(${feet.x}px, ${feet.y}px) translate(-50%, -100%)`, height, width: height }}>
        <i style={{ maskImage: `url("${picture}")`, WebkitMaskImage: `url("${picture}")` }} />
        <span className="you-name">You</span>
      </div>
    </div>
  )
}
