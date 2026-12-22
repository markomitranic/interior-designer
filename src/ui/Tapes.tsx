import { X } from 'lucide-react'
import type { Session, SessionState } from '../session/session'
import { lengthOf, type Tape } from '../viewer/ruler'
import { centredOn, distanceOnScreen, Lines } from './Distances'
import { toast } from './toast'
import { useEachFrame } from './useEachFrame'
import './Tapes.css'

export function removeTape(session: Session, tape: Tape) {
  session.removeTape(tape)
  toast('Measurement removed', { action: { label: 'Undo', run: () => session.addTape(tape) } })
}

export function Tapes({ session, state: { tapes, tape: open, walls, inside } }: { session: Session, state: SessionState }) {
  const { viewer } = session
  const roofed = walls === 'roof' && !inside
  const showing = !roofed ? tapes : tapes.filter(tape => {
    const line = viewer.tapeLine(tape)
    return line && !viewer.isUnderRoof(line.from) && !viewer.isUnderRoof(line.to)
  })
  const drawn = useEachFrame(session, () => showing.flatMap(tape => {
    const line = viewer.tapeLine(tape)
    return line ? distanceOnScreen(viewer, line, lengthOf(line), 0).map(distance => ({ ...distance, tape })) : []
  }))

  if (!drawn) return null

  return (
    <div className="guides ruler" role="group" aria-label="Measurements">
      <Lines distances={drawn} />
      {drawn.map(({ tape, label, at }) => (
        <div key={tape.id} className={`tape ${open === tape.id ? 'open' : ''}`} style={centredOn(at)}>
          <button className="guide-label" aria-expanded={open === tape.id} onClick={() => session.openTape(open === tape.id ? null : tape.id)}>
            {label}
          </button>
          {open === tape.id && (
            <button className="tape-remove" onClick={() => removeTape(session, tape)} aria-label="Remove measurement">
              <X size={14} strokeWidth={2.75} />
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
