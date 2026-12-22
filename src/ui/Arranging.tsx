import { Move, MoveHorizontal, MoveVertical, RotateCw } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Vector3Tuple } from 'three'
import type { Session } from '../session/session'
import type { Action, Guides as ViewerGuides, Plane } from '../viewer/arrange'
import { TodoButton } from './Pins'
import './Arranging.css'

export function Crosshair({ session }: { session: Session }) {
  const element = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let frame = 0

    const follow = (event: PointerEvent) => {
      const node = element.current
      if (!node) return

      const onStage = event.target instanceof HTMLCanvasElement
      node.style.transform = `translate(${Math.round(event.clientX)}px, ${Math.round(event.clientY)}px)`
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
      <span className="crosshair-centre" />
    </div>
  )
}

type Point = { x: number, y: number }

type Drawn = {
  distances: { from: Point, to: Point, label: string, at: Point }[]
  ghosts: Point[][]
  reading: (Point & { label: string }) | null
  handles: (Point & { plane: Plane }) | null
  hint: string | null
}

const MIN_LINE = 10
const MIN_LABEL = 46
const ASIDE = 20
const CLASHES = 3
const HANDLES = { width: 180, height: 44, below: 24, margin: 98 }

const moves: Record<Plane, string> = {
  map: 'Move',
  floor: 'Move across the floor',
  wall: 'Move sideways along the wall',
}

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

function hints(action: Action, plane: Plane, fromHandle: boolean) {
  if (action === 'turn') return 'Turns in steps of 15°. Hold Ctrl for any angle'
  if (action === 'lift') return plane === 'wall' ? 'Raise or lower' : 'Stops at the floor and at surfaces. Hold Ctrl for any height'
  return plane === 'wall' && !fromHandle ? 'Move along the wall, up and down too' : moves[plane]
}

function hintFor({ action, plane, fromHandle, held, atWall }: NonNullable<ViewerGuides['doing']>) {
  const how = atWall ? 'Held at the wall. Keep dragging to get past it, or hold Ctrl' : hints(action, plane, fromHandle)
  return held ? `${how} · Click to put it down` : how
}

type Seen = Point & { hidden: boolean }

const within = (value: number, from: number, to: number) => Math.min(Math.max(value, from), to)

function handlesAt(centre: Seen, corners: Seen[]): Point | null {
  if (centre.hidden) return null

  const close = corners.some(({ hidden }) => hidden)
  const left = close ? 0 : Math.min(...corners.map(({ x }) => x))
  const right = close ? innerWidth : Math.max(...corners.map(({ x }) => x))
  const top = close ? 0 : Math.min(...corners.map(({ y }) => y))
  const bottom = close ? innerHeight : Math.max(...corners.map(({ y }) => y))
  if (right < 0 || left > innerWidth || bottom < 0 || top > innerHeight) return null

  const roomy = right - left >= HANDLES.width && bottom - top >= HANDLES.height
  return {
    x: within(centre.x, HANDLES.margin, innerWidth - HANDLES.margin),
    y: within(roomy ? centre.y : bottom + HANDLES.below, HANDLES.margin, innerHeight - HANDLES.margin),
  }
}

function useEachFrame<T>(session: Session, measure: (screen: (at: Vector3Tuple) => Seen) => T) {
  const [drawn, setDrawn] = useState<T | null>(null)

  const measuring = useRef(measure)
  measuring.current = measure

  useEffect(() => {
    let last = ''

    return session.viewer.onFrame(() => {
      const next = measuring.current(at => {
        const { x, y, hidden } = session.viewer.toScreen(at)
        return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, hidden }
      })

      const key = JSON.stringify(next)
      if (key === last) return
      last = key
      setDrawn(next)
    })
  }, [session])

  return drawn
}

export function Clashes({ session }: { session: Session }) {
  const clashes = useEachFrame(session, screen => session.viewer.contacts()
    .slice(0, CLASHES)
    .map(({ name, at }) => ({ ...screen(at), name }))
    .filter(({ hidden }) => !hidden))

  return (
    <div className="guides" aria-hidden="true">
      {clashes?.map(({ x, y, name }) => (
        <span key={name} className="clash" style={{ transform: `translate3d(${x}px, ${y}px, 0) translate(-50%, calc(-100% - 22px))` }}>
          {name}
        </span>
      ))}
    </div>
  )
}

export function Guides({ session, writing }: { session: Session, writing: boolean }) {
  const drawn = useEachFrame(session, (screen): Drawn | null => {
    const guides = session.viewer.guides()
    const handlesOf = (handles: ViewerGuides['handles']) => {
      const at = handles && handlesAt(screen(handles.centre), handles.corners.map(screen))
      return at && { ...at, plane: handles.plane }
    }

    return guides && {
      distances: guides.distances.flatMap(({ from, to, length }) => {
        const start = screen(from)
        const end = screen(to)
        const span = Math.hypot(end.x - start.x, end.y - start.y)
        if (span < MIN_LINE || start.hidden || end.hidden) return []
        return [{ from: start, to: end, label: centimetres(length), at: labelAt(start, end) }]
      }),
      ghosts: guides.ghosts.map(corners => corners.map(screen)).filter(corners => !corners.some(({ hidden }) => hidden)),
      handles: handlesOf(guides.handles),
      hint: guides.doing && hintFor(guides.doing),
      reading: guides.turn
        ? { x: guides.turn.x, y: guides.turn.y, label: degrees(guides.turn.degrees, !guides.turn.snapped) }
        : guides.height && { x: guides.height.x, y: guides.height.y, label: `${centimetres(guides.height.above)} above the floor` },
    }
  })

  if (!drawn) return null

  return (
    <>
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
        {drawn.reading && (
          <span className="plate reading" style={{ transform: `translate3d(${drawn.reading.x + 18}px, ${drawn.reading.y + 18}px, 0)` }}>
            {drawn.reading.label}
          </span>
        )}
      </div>

      {drawn.handles && !writing && (
        <div className="handles" style={{ transform: `translate3d(${drawn.handles.x}px, ${drawn.handles.y}px, 0) translate(-50%, -50%)` }}>
          <TodoButton session={session} />
          {drawn.handles.plane !== 'map' && (
            <Handle label="Raise or lower" onTake={event => session.viewer.takeHandle('lift', event)}>
              <MoveVertical size={18} />
            </Handle>
          )}
          <Handle label={moves[drawn.handles.plane]} onTake={event => session.viewer.takeHandle('move', event)}>
            {drawn.handles.plane === 'wall' ? <MoveHorizontal size={18} /> : <Move size={17} className={drawn.handles.plane} />}
          </Handle>
          <Handle label="Turn" onTake={event => session.viewer.takeHandle('turn', event)}>
            <RotateCw size={16} />
          </Handle>
        </div>
      )}

      {drawn.hint && <div className="placing-hint glass">{drawn.hint}</div>}
    </>
  )
}

function Handle({ label, onTake, children }: { label: string, onTake: (event: PointerEvent) => void, children: ReactNode }) {
  return (
    <button className="plate" tabIndex={-1} aria-label={label} data-tip={label} onPointerDown={event => onTake(event.nativeEvent)} onContextMenu={event => event.preventDefault()}>
      {children}
    </button>
  )
}
