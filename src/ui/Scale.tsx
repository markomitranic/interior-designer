import { useEffect, useRef, useState } from 'react'
import type { Session } from '../session/session'
import { Height } from './Height'
import { Zoom } from './Zoom'

export function Scale({ session, planning, flat }: { session: Session, planning: boolean, flat: boolean }) {
  const [firstPerson, setFirstPerson] = useState(() => session.viewer.distance() === 0)
  const turning = useRef(false)

  const read = () => {
    if (!turning.current) setFirstPerson(session.viewer.distance() === 0)
  }

  useEffect(() => session.viewer.onCameraChange(read), [session])

  if (firstPerson || !planning) {
    return <Height session={session} other={planning ? { hint: 'Click or scroll out to the dollhouse', scroll: 'out', go: session.viewer.stepOut } : undefined} />
  }

  return (
    <Zoom
      session={session}
      other={flat ? undefined : { hint: 'Click or scroll in to first person', scroll: 'in', go: session.viewer.standUp }}
      onGrab={() => { turning.current = true }}
      onLetGo={() => {
        turning.current = false
        read()
      }}
    />
  )
}
