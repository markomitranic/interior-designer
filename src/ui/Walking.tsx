import { Footprints, Mouse, MousePointerClick } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Session, SessionState } from '../session/session'
import './Walking.css'

export function Walking({ session, state }: { session: Session, state: SessionState }) {
  if (state.walking) return <Controls />
  if (state.placing || state.draft) return null

  if (state.inside) return <p className="walk-start glass inside"><MousePointerClick size={17} />Click to walk around</p>

  return <button className="walk-start glass" onClick={session.viewer.walk}><Footprints size={17} />Walk around</button>
}

function Controls() {
  const [held, setHeld] = useState<string[]>([])

  useEffect(() => {
    const press = ({ code }: KeyboardEvent) => setHeld(codes => codes.includes(code) ? codes : [...codes, code])
    const release = ({ code }: KeyboardEvent) => setHeld(codes => codes.filter(other => other !== code))
    window.addEventListener('keydown', press)
    window.addEventListener('keyup', release)
    return () => {
      window.removeEventListener('keydown', press)
      window.removeEventListener('keyup', release)
    }
  }, [])

  return (
    <div className="walk-controls" data-testid="walking">
      <span className="walk-dot" />
      <WalkingKeys held={held} />
    </div>
  )
}

export function WalkingKeys({ held }: { held: string[] }) {
  const cap = (label: string, ...codes: string[]) => <kbd className={codes.some(code => held.includes(code)) ? 'held' : undefined}>{label}</kbd>

  return (
    <dl>
      <div>
        <dt className="walk-keys">
          {cap('W', 'KeyW', 'ArrowUp')}
          {cap('A', 'KeyA', 'ArrowLeft')}
          {cap('S', 'KeyS', 'ArrowDown')}
          {cap('D', 'KeyD', 'ArrowRight')}
        </dt>
        <dd>Walk</dd>
      </div>
      <div>
        <dt><Mouse strokeWidth={1.5} /></dt>
        <dd>Look around</dd>
      </div>
      <div>
        <dt>{cap('Space', 'Space')}</dt>
        <dd>Go up</dd>
      </div>
      <div>
        <dt>{cap('Shift', 'ShiftLeft', 'ShiftRight')}</dt>
        <dd>Go down</dd>
      </div>
      <div>
        <dt>{cap('N', 'KeyN')}</dt>
        <dd>Add a to-do</dd>
      </div>
      <div>
        <dt>{cap('Esc', 'Escape')}</dt>
        <dd>Get the cursor back</dd>
      </div>
    </dl>
  )
}
