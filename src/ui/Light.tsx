import { Moon, Sun, SunMoon } from 'lucide-react'
import type { Session, SessionState } from '../session/session'
import type { Daylight } from '../viewer/viewer'
import './Light.css'

const daylights: { daylight: Daylight, label: string, tip: string, Icon: typeof Sun }[] = [
  { daylight: 'auto', label: 'Auto', tip: 'Follows your system', Icon: SunMoon },
  { daylight: 'day', label: 'Day', tip: 'Day', Icon: Sun },
  { daylight: 'evening', label: 'Evening', tip: 'Evening', Icon: Moon },
]

export function Light({ session, state, shortcut = '' }: { session: Session, state: SessionState, shortcut?: string }) {
  return (
    <div className="segmented light" role="group" aria-label="Light">
      {daylights.map(({ daylight, label, tip, Icon }) => (
        <button key={daylight} aria-pressed={state.daylight === daylight} onClick={() => session.setDaylight(daylight)} title={`${tip}  ${shortcut}`.trim()}>
          <Icon size={15} />
          {label}
        </button>
      ))}
    </div>
  )
}
