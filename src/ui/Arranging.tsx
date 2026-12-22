import { useEffect, useRef, useState } from 'react'
import type { Vector3Tuple } from 'three'
import type { Session } from '../session/session'
import './Arranging.css'

export function Crosshair({ session }: { session: Session }) {
  const element = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let frame = 0

    const follow = (event: PointerEvent) => {
      const node = element.current
      if (!node) return

      const onStage = event.target instanceof HTMLCanvasElement
      node.style.setProperty('--x', `${Math.round(event.clientX)}px`)
      node.style.setProperty('--y', `${Math.round(event.clientY)}px`)
      node.classList.toggle('shown', onStage || document.pointerLockElement !== null)

      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => node.classList.toggle('grab', onStage && session.viewer.grabs(event.clientX, event.clientY)))
    }

    const hide = () => element.current?.classList.remove('shown')

    window.addEventListener('pointermove', follow)
    document.documentElement.addEventListener('pointerleave', hide)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', follow)
      document.documentElement.removeEventListener('pointerleave', hide)
    }
  }, [session])

  return (
    <div ref={element} className="crosshair" aria-hidden="true">
      <span className="crosshair-line west" />
      <span className="crosshair-line east" />
      <span className="crosshair-line north" />
      <span className="crosshair-line south" />
      <span className="crosshair-box" />
    </div>
  )
}

type Point = { x: number, y: number }

type Drawn = {
  distances: { from: Point, to: Point, label: string, at: Point }[]
  ghosts: Point[][]
  turn: (Point & { label: string }) | null
}

const MIN_LINE = 10
const MIN_LABEL = 46
const ASIDE = 20

const centimetres = (metres: number) => `${Math.round(metres * 100)} cm`

const degrees = (value: number, signed: boolean) => `${signed && value > 0 ? '+' : ''}${Math.round(value)}°`

function across(from: Point, to: Point, reach: number) {
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1
  return { x: -(to.y - from.y) / length * reach, y: (to.x - from.x) / length * reach }
}

function ticks(from: Point, to: Point) {
  const side = across(from, to, 5)
  return [from, to].map(end => `M${end.x - side.x},${end.y - side.y}L${end.x + side.x},${end.y + side.y}`).join('')
}

function labelAt(from: Point, to: Point) {
  const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }
  if (Math.hypot(to.x - from.x, to.y - from.y) >= MIN_LABEL) return middle

  const side = across(from, to, ASIDE)
  return { x: middle.x + Math.abs(side.x), y: middle.y - Math.abs(side.y) }
}

export function Guides({ session }: { session: Session }) {
  const [drawn, setDrawn] = useState<Drawn | null>(null)

  useEffect(() => {
    let last = ''

    return session.viewer.onFrame(() => {
      const guides = session.viewer.guides()
      const screen = (at: Vector3Tuple) => {
        const { x, y, hidden } = session.viewer.toScreen(at)
        return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, hidden }
      }

      const next: Drawn | null = guides && {
        distances: guides.distances.flatMap(({ from, to, length }) => {
          const start = screen(from)
          const end = screen(to)
          const span = Math.hypot(end.x - start.x, end.y - start.y)
          if (span < MIN_LINE || start.hidden || end.hidden) return []
          return [{ from: start, to: end, label: centimetres(length), at: labelAt(start, end) }]
        }),
        ghosts: guides.ghosts.map(corners => corners.map(screen)).filter(corners => !corners.some(({ hidden }) => hidden)),
        turn: guides.turn && { x: guides.turn.x, y: guides.turn.y, label: degrees(guides.turn.degrees, !guides.turn.snapped) },
      }

      const key = JSON.stringify(next)
      if (key === last) return
      last = key
      setDrawn(next)
    })
  }, [session])

  if (!drawn) return null

  return (
    <div className="guides" aria-hidden="true">
      <svg>
        {drawn.ghosts.map((corners, index) => (
          <polygon key={index} className="ghost" points={corners.map(({ x, y }) => `${x},${y}`).join(' ')} />
        ))}
        {drawn.distances.map(({ from, to }, index) => (
          <g key={index} className="distance">
            <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} />
            <path d={ticks(from, to)} />
          </g>
        ))}
      </svg>
      {drawn.distances.map(({ at, label }, index) => (
        <span key={index} className="guide-label" style={{ transform: `translate3d(${at.x}px, ${at.y}px, 0) translate(-50%, -50%)` }}>
          {label}
        </span>
      ))}
      {drawn.turn && (
        <span className="guide-label turn" style={{ transform: `translate3d(${drawn.turn.x + 18}px, ${drawn.turn.y + 18}px, 0)` }}>
          {drawn.turn.label}
        </span>
      )}
    </div>
  )
}
