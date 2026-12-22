import { Check, ChevronDown } from 'lucide-react'
import { useState } from 'react'
import type { Session, SessionState } from '../session/session'
import { toast } from './toast'
import './Decisions.css'

const letter = (index: number) => String.fromCharCode(65 + index)

export function Decisions({ session, state }: { session: Session, state: SessionState }) {
  const [accepting, setAccepting] = useState<string | null>(null)

  async function accept(name: string) {
    setAccepting(name)
    try {
      await session.accept(name)
      toast(`Kept ${state.choices[name]}`)
    } catch (error) {
      toast((error as Error).message, { failed: true })
    }
    setAccepting(null)
  }

  return (
    <div className="decisions">
      <header><strong>Open decisions</strong></header>

      {state.decisions.map(({ name, options }, index) => (
        <details key={name} name="decisions" open={index === 0}>
          <summary>
            <span>
              {name}
              <small>{state.choices[name]}</small>
            </span>
            <ChevronDown size={16} />
          </summary>

          <div role="group" aria-label={name}>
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

            <button className="button primary small" disabled={accepting === name} onClick={() => accept(name)}>
              <Check size={14} strokeWidth={2.5} />
              <span>{accepting === name ? 'Accepting…' : `Accept ${state.choices[name]}`}</span>
            </button>
          </div>
        </details>
      ))}
    </div>
  )
}
