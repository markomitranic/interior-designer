import { Move, MoveHorizontal, MoveVertical, RotateCw } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import type { Session } from '../session/session'
import type { Action, Guides as ViewerGuides, Plane } from '../viewer/arrange'
import { centimetres, centredOn, Distances, distanceOnScreen, type Distance } from './Distances'
import { TodoButton } from './Pins'
import { useEachFrame, type Point, type Seen } from './useEachFrame'
import './Arranging.css'

const GRAB_INTERVAL_MS = 45

export function Crosshair({ session }: { session: Session }) {
  const container = useRef<HTMLDivElement>(null)
  const horizontal = useRef<HTMLSpanElement>(null)
  const vertical = useRef<HTMLSpanElement>(null)
  const centre = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    let shown = false
    let grabbing = false
    let lastGrabAt = 0
    let grabTimer = 0
    let lastX = -1
    let lastY = -1

    const setShown = (next: boolean) => {
      if (shown === next) return
      shown = next
      container.current?.classList.toggle('shown', next)
    }

    const setGrab = (next: boolean) => {
      if (grabbing === next) return
      grabbing = next
      container.current?.classList.toggle('grab', next)
    }

    const place = (x: number, y: number) => {
      const dpr = window.devicePixelRatio || 1
      const transform = `translate3d(${Math.round(x * dpr) / dpr}px, ${Math.round(y * dpr) / dpr}px, 0)`
      if (horizontal.current) horizontal.current.style.transform = transform
      if (vertical.current) vertical.current.style.transform = transform
      if (centre.current) centre.current.style.transform = transform
    }

    const checkGrab = (x: number, y: number, onStage: boolean) => {
      if (!onStage) {
        clearTimeout(grabTimer)
        grabTimer = 0
        setGrab(false)
        return
      }
      const now = performance.now()
      if (now - lastGrabAt >= GRAB_INTERVAL_MS) {
        lastGrabAt = now
        clearTimeout(grabTimer)
        grabTimer = 0
        setGrab(session.viewer.grabs(x, y))
        return
      }
      if (!grabTimer) {
        grabTimer = window.setTimeout(() => {
          grabTimer = 0
          lastGrabAt = performance.now()
          setGrab(shown && session.viewer.grabs(lastX, lastY))
        }, GRAB_INTERVAL_MS)
      }
    }

    const follow = (event: PointerEvent) => {
      const onStage = event.target instanceof HTMLCanvasElement
      const visible = onStage || document.pointerLockElement !== null
      const { clientX: x, clientY: y } = event
      if (x === lastX && y === lastY && visible === shown) return

      lastX = x
      lastY = y
      setShown(visible)
      if (visible) place(x, y)
      checkGrab(x, y, onStage)
    }

    const onRaw = (event: Event) => follow(event as PointerEvent)

    const hide = () => {
      clearTimeout(grabTimer)
      grabTimer = 0
      setShown(false)
      setGrab(false)
    }

    const supportsRaw = 'onpointerrawupdate' in window
    if (supportsRaw) window.addEventListener('pointerrawupdate', onRaw)
    window.addEventListener('pointermove', follow)
    document.documentElement.addEventListener('pointerleave', hide)
    return () => {
      clearTimeout(grabTimer)
      if (supportsRaw) window.removeEventListener('pointerrawupdate', onRaw)
      window.removeEventListener('pointermove', follow)
      document.documentElement.removeEventListener('pointerleave', hide)
    }
  }, [session])

  return (
    <div ref={container} className="crosshair" aria-hidden="true">
      <span ref={horizontal} className="crosshair-x" />
      <span ref={vertical} className="crosshair-y" />
      <span ref={centre} className="crosshair-centre" />
    </div>
  )
}

type Drawn = {
  distances: Distance[]
  ghosts: Point[][]
  reading: (Point & { label: string }) | null
  handles: (Point & { plane: Plane, lifts: boolean }) | null
  hint: string | null
}

const MIN_LINE = 10
const CLASHES = 3
const HANDLES = { width: 180, height: 44, below: 24, margin: 98 }

const moves: Record<Plane, string> = {
  map: 'Move',
  floor: 'Move across the floor',
  wall: 'Move sideways along the wall',
}

const degrees = (value: number, signed: boolean) => `${signed && value > 0 ? '+' : ''}${Math.round(value)}°`

function hints(action: Action, plane: Plane, fromHandle: boolean) {
  if (action === 'turn') return 'Circle around it to turn it, in steps of 15°. Hold Ctrl for any angle'
  if (action === 'lift') return 'Raise or lower'
  return plane === 'wall' && !fromHandle ? 'Move along the wall, up and down too' : moves[plane]
}

function hintFor({ action, plane, fromHandle, held, atWall }: NonNullable<ViewerGuides['doing']>) {
  const how = atWall ? 'Held at the wall. Keep dragging to get past it, or hold Ctrl' : hints(action, plane, fromHandle)
  return held ? `${how} · Click to put it down` : how
}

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
      return at && { ...at, plane: handles.plane, lifts: handles.lifts }
    }

    return guides && {
      distances: guides.distances.flatMap(line => distanceOnScreen(session.viewer, line, line.length, MIN_LINE)),
      ghosts: guides.ghosts.map(corners => corners.map(screen)).filter(corners => !corners.some(({ hidden }) => hidden)),
      handles: handlesOf(guides.handles),
      hint: guides.doing && hintFor(guides.doing),
      reading: guides.turn
        ? { x: guides.turn.x, y: guides.turn.y, label: degrees(guides.turn.degrees, !guides.turn.snapped) }
        : guides.height && { x: guides.height.x, y: guides.height.y, label: `${centimetres(Math.abs(guides.height.above))} ${guides.height.above < -0.005 ? 'below' : 'above'} the floor` },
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
        </svg>
        <Distances distances={drawn.distances} />
        {drawn.reading && (
          <span className="plate reading" style={{ transform: `translate3d(${drawn.reading.x + 18}px, ${drawn.reading.y + 18}px, 0)` }}>
            {drawn.reading.label}
          </span>
        )}
      </div>

      {drawn.handles && !writing && (
        <div className="handles" style={centredOn(drawn.handles)}>
          <TodoButton session={session} />
          {drawn.handles.lifts && (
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
