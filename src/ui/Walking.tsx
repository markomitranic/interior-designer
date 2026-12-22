import { Mouse, MousePointerClick } from 'lucide-react'
import { useEffect, useState } from 'react'
import './Walking.css'

export function Walking() {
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
  const cap = (label: string, code: string) => <kbd className={held.includes(code) ? 'held' : undefined}>{label}</kbd>

  return (
    <dl>
      <div>
        <dt className="walk-keys">
          {cap('W', 'KeyW')}
          {cap('A', 'KeyA')}
          {cap('S', 'KeyS')}
          {cap('D', 'KeyD')}
        </dt>
        <dd>Walk</dd>
      </div>
      <div>
        <dt><Mouse strokeWidth={1.5} /></dt>
        <dd>Look around</dd>
      </div>
      <div>
        <dt>{cap('↑', 'ArrowUp')}</dt>
        <dd>Go up</dd>
      </div>
      <div>
        <dt>{cap('↓', 'ArrowDown')}</dt>
        <dd>Go down</dd>
      </div>
      <div>
        <dt>{cap('N', 'KeyN')}</dt>
        <dd>Add a to-do</dd>
      </div>
      <div>
        <dt className="walk-stop"><MousePointerClick strokeWidth={1.5} />{cap('Esc', 'Escape')}</dt>
        <dd>Click to exit</dd>
      </div>
    </dl>
  )
}
