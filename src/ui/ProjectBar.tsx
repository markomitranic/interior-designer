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
    <header className="project-bar glass">
      <img src="/favicon.svg" alt="" width={22} height={22} />
      <strong title={name}>{name}</strong>
      <span className={`status ${phase}`} data-testid="status">
        <i key={state.updatedAt} className="dot" />
        {label}
      </span>
      <button className="icon-button small" onClick={onLeave} data-tip="Switch project" aria-label="Switch project">
        <ArrowLeftRight size={15} />
      </button>
    </header>
  )
}
