import { Check } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Session, SessionState } from '../session/session'
import { toast } from './toast'
import './Decisions.css'

function monogram(name: string) {
  const [first = '', second] = name.trim().split(/\s+/)
  return second ? `${first[0]}${second[0]}`.toUpperCase() : `${first.slice(0, 1).toUpperCase()}${first.slice(1, 2)}`
}

const letter = (index: number) => String.fromCharCode(65 + index)

export function Decisions({ session, state }: { session: Session, state: SessionState }) {
  const [accepting, setAccepting] = useState<string | null>(null)
  const [accepted, setAccepted] = useState<string[]>([])
  const open = state.decisions.filter(({ name }) => !accepted.includes(name))

  useEffect(() => setAccepted([]), [state.updatedAt])

  async function accept(name: string) {
    setAccepting(name)
    try {
      await session.accept(name)
      setAccepted(current => [...current, name])
      toast(`Kept ${state.choices[name]}`)
    } catch (error) {
      toast((error as Error).message, true)
    }
    setAccepting(null)
  }

  if (!open.length) return null

  return (
    <nav className="decisions glass" aria-label="Open decisions">
      {open.map(({ name, options }) => (
        <div key={name} className="decision">
          <button className="decision-tile" aria-label={name}>
            {monogram(name)}
            <span className="pips">
              {options.map(option => <i key={option} className={state.choices[name] === option ? 'on' : undefined} />)}
            </span>
          </button>

          <div className="decision-menu">
            <div role="group" aria-label={name}>
              <header>
                <small>Open decision</small>
                <strong>{name}</strong>
              </header>

              {options.map((option, index) => (
                <button
                  key={option}
                  className="option"
                  aria-pressed={state.choices[name] === option}
                  onPointerEnter={() => session.tryOption(name, option)}
                  onPointerLeave={() => session.tryOption(name, null)}
                  onFocus={() => session.tryOption(name, option)}
                  onBlur={() => session.tryOption(name, null)}
                  onClick={() => session.choose(name, option)}
                >
                  <span className="swatch">{letter(index)}</span>
                  <span className="option-name">{option}</span>
                  {state.choices[name] === option && <Check size={15} />}
                </button>
              ))}

              <footer>
                <button className="button primary small" disabled={accepting === name} onClick={() => accept(name)}>
                  <Check size={14} strokeWidth={2.5} />
                  <span>{accepting === name ? 'Accepting…' : `Accept ${state.choices[name]}`}</span>
                </button>
              </footer>
            </div>
          </div>
        </div>
      ))}
    </nav>
  )
}
