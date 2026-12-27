import { useEffect, useState } from 'react'
import type { Session } from '../session/session'
import './Compass.css'

export function Compass({ session, north }: { session: Session, north: number }) {
  const [heading, setHeading] = useState(session.viewer.planHeading())

  useEffect(() => session.viewer.onCameraChange(() => setHeading(session.viewer.planHeading())), [session])

  return (
    <div className="compass glass" role="img" aria-label="North" title="North">
      <svg viewBox="-20 -20 40 40" style={{ transform: `rotate(${north - heading * 180 / Math.PI}deg)` }}>
        <path d="M0 -7 L6 11 L0 7 L-6 11 Z" />
        <text y="-10">N</text>
      </svg>
    </div>
  )
}
