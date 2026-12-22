import { Ruler as RulerIcon } from 'lucide-react'
import { useEffect, useRef } from 'react'
import type { Session } from '../session/session'
import { lengthOf, type End, type Reading, type Ruler as RulerState } from '../viewer/ruler'
import { centredOn, Distances, distanceOnScreen } from './Distances'
import { useEachFrame } from './useEachFrame'
import './Ruler.css'

export function RulerButton({ session, measuring }: { session: Session, measuring: boolean }) {
  return (
    <button className="ruler-button glass" aria-pressed={measuring} onClick={session.toggleRuler} title="Measure between two points  M">
      <RulerIcon size={19} />
      Measure
    </button>
  )
}

export function Ruler({ session, ruler: { from } }: { session: Session, ruler: RulerState }) {
  return (
    <>
      <Live key={from?.at.join()} session={session} from={from} />
      <div className="placing-hint glass">
        {from ? 'Click where it ends' : 'Click where to measure from'}
        {from && <span><kbd>⇧</kbd> Straight</span>}
        <span><kbd>Ctrl</kbd> No snapping</span>
        <kbd>Esc</kbd>
      </div>
    </>
  )
}

function Live({ session, from }: { session: Session, from: End | null }) {
  const pointer = useRef({ clientX: 0, clientY: 0, shiftKey: false, ctrlKey: false, onStage: false })
  const reading = useRef<Reading | null>(null)
  const stale = useRef(false)

  useEffect(() => {
    const follow = ({ clientX, clientY, shiftKey, ctrlKey, target }: PointerEvent) => {
      pointer.current = { clientX, clientY, shiftKey, ctrlKey, onStage: target instanceof HTMLCanvasElement }
      stale.current = true
    }

    const switchKeys = ({ shiftKey, ctrlKey }: KeyboardEvent) => {
      Object.assign(pointer.current, { shiftKey, ctrlKey })
      stale.current = true
    }

    const stopFollowing = session.viewer.onCameraChange(() => { stale.current = true })
    window.addEventListener('pointermove', follow)
    window.addEventListener('keydown', switchKeys)
    window.addEventListener('keyup', switchKeys)
    return () => {
      stopFollowing()
      window.removeEventListener('pointermove', follow)
      window.removeEventListener('keydown', switchKeys)
      window.removeEventListener('keyup', switchKeys)
    }
  }, [session])

  const drawn = useEachFrame(session, screen => {
    const { clientX, clientY, onStage, ...keys } = pointer.current
    if (stale.current) reading.current = onStage ? session.viewer.measure(clientX, clientY, from, keys) : null
    stale.current = false

    const now = reading.current
    const line = from && now && { from: from.at, to: now.end.at }
    return {
      distances: line ? distanceOnScreen(session.viewer, line, lengthOf(line), 0) : [],
      start: from && screen(from.at),
      caught: now?.caught ? { ...screen(now.caught.at), kind: now.caught.kind } : null,
    }
  })

  if (!drawn) return null
  const { distances, start, caught } = drawn

  return (
    <div className="guides ruler" role="group" aria-label="New measurement">
      <Distances distances={distances} />
      {start && !start.hidden && <span className="ruler-start" style={centredOn(start)} />}
      {caught && !caught.hidden && <span className={`ruler-caught ${caught.kind}`} style={centredOn(caught)} />}
    </div>
  )
}
