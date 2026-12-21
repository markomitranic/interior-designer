import { ArrowLeftRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { SessionState } from '../session/session'
import { ago } from './time'
import './ProjectBar.css'

type Props = { name: string, state: SessionState, onLeave: () => void }

function useNow(every = 1000) {
  const [now, setNow] = useState(Date.now())

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), every)
    return () => clearInterval(timer)
  }, [every])

  return now
}

export function ProjectBar({ name, state, onLeave }: Props) {
  const now = useNow()

  const phase = state.error ? 'error' : state.updatedAt ? 'live' : 'loading'

  const label =
    phase === 'error' ? 'Error in the model'
    : phase === 'loading' ? 'Loading'
    : state.preview ? 'Viewing an older version'
    : `Live · updated ${ago(state.updatedAt ?? now, now)}`

  return (
    <header className="project-bar">
      <button className="glass" onClick={onLeave} aria-label="Switch project" aria-describedby="project-status">
        <img src="/favicon.svg" alt="" width={22} height={22} />
        <strong title={name}>{name}</strong>
        <span id="project-status" className={`status ${phase}`} data-testid="status">
          <i key={state.updatedAt} className="dot" />
          {label}
        </span>
        <span className="switch">
          <ArrowLeftRight size={15} />
        </span>
      </button>
    </header>
  )
}
