import { useEffect, useState } from 'react'
import type { Session } from '../session/session'
import './Places.css'

export function Places({ session }: { session: Session }) {
  const [at, setAt] = useState(session.viewer.whereabouts())

  useEffect(() => session.viewer.onCameraChange(() => setAt(session.viewer.whereabouts())), [session])

  return (
    <div className="places glass">
      <div className="segmented" role="group" aria-label="Where you are">
        <button aria-pressed={at === 'inside'} onClick={session.viewer.stepIn}>Inside</button>
        <button aria-pressed={at === 'dollhouse'} onClick={session.viewer.stepOut}>Dollhouse</button>
      </div>
    </div>
  )
}
