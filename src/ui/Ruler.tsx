import { Ruler as RulerIcon } from 'lucide-react'
import { useEffect, useRef } from 'react'
import type { Session } from '../session/session'
import { lengthOf, type Measured, type Ruler as RulerState } from '../viewer/ruler'
import { Distances, distanceOnScreen } from './Distances'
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
      {from && <Stretching key={from.join()} session={session} from={from} />}
      <div className="placing-hint glass">
        {from ? <>Click where it ends <span><kbd>⇧</kbd> Straight</span></> : 'Click where to measure from'}
        <kbd>Esc</kbd>
      </div>
    </>
  )
}

function Stretching({ session, from }: { session: Session, from: Measured['from'] }) {
  const pointer = useRef({ x: 0, y: 0, onStage: false, straight: false })
  const to = useRef<Measured['to'] | null>(from)
  const stale = useRef(false)

  useEffect(() => {
    const follow = ({ clientX, clientY, target, shiftKey }: PointerEvent) => {
      pointer.current = { x: clientX, y: clientY, onStage: target instanceof HTMLCanvasElement, straight: shiftKey }
      stale.current = true
    }

    const straighten = ({ key, type }: KeyboardEvent) => {
      if (key !== 'Shift') return
      pointer.current.straight = type === 'keydown'
      stale.current = true
    }

    const stopFollowing = session.viewer.onCameraChange(() => { stale.current = true })
    window.addEventListener('pointermove', follow)
    window.addEventListener('keydown', straighten)
    window.addEventListener('keyup', straighten)
    return () => {
      stopFollowing()
      window.removeEventListener('pointermove', follow)
      window.removeEventListener('keydown', straighten)
      window.removeEventListener('keyup', straighten)
    }
  }, [session])

  const drawn = useEachFrame(session, screen => {
    const { x, y, onStage, straight } = pointer.current
    if (stale.current) to.current = onStage ? session.viewer.measure(x, y, from, straight) : null
    stale.current = false

    const line = to.current && { from, to: to.current }
    return { distances: line ? distanceOnScreen(session.viewer, line, lengthOf(line), 0) : [], start: screen(from) }
  })

  if (!drawn) return null
  const { distances, start } = drawn

  return (
    <div className="guides ruler" role="group" aria-label="New measurement">
      <Distances distances={distances} />
      {!start.hidden && <span className="ruler-start" style={{ transform: `translate3d(${start.x}px, ${start.y}px, 0)` }} />}
    </div>
  )
}
