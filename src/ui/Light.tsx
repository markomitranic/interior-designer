import { Cloud, FastForward, Flower2, Leaf, Pause, Play, Snowflake, Sun } from 'lucide-react'
import type { Pace } from '../session/clock'
import type { Session, SessionState } from '../session/session'
import { clock, COPENHAGEN, sunTimes, type Daylight, type Season, type Weather } from '../viewer/sun'
import { Slider, type Mark } from './Slider'
import './Light.css'

const daylights: { daylight: Daylight, label: string, tip: string }[] = [
  { daylight: 'auto', label: 'Auto', tip: 'Follows your system' },
  { daylight: 'dawn', label: 'Dawn', tip: 'Dawn, half an hour after sunrise' },
  { daylight: 'day', label: 'Day', tip: 'Day, at 11:00' },
  { daylight: 'dusk', label: 'Dusk', tip: 'Dusk, half an hour before sunset' },
  { daylight: 'evening', label: 'Evening', tip: 'Evening, an hour after sunset' },
]

const seasons: { season: Season, label: string, tip: string, Icon: typeof Sun }[] = [
  { season: 'spring', label: 'Spring', tip: 'Spring, 20 March', Icon: Flower2 },
  { season: 'summer', label: 'Summer', tip: 'Summer, 21 June', Icon: Sun },
  { season: 'autumn', label: 'Autumn', tip: 'Autumn, 22 September', Icon: Leaf },
  { season: 'winter', label: 'Winter', tip: 'Winter, 21 December', Icon: Snowflake },
]

const paces: { pace: Pace, label: string, tip: string, Icon: typeof Sun }[] = [
  { pace: 'paused', label: 'Pause', tip: 'Stop the clock', Icon: Pause },
  { pace: 'normal', label: 'Play', tip: 'Let time pass: a day an hour, and nights four times faster', Icon: Play },
  { pace: 'fast', label: 'Fast forward', tip: 'Fast forward: an hour a second', Icon: FastForward },
]

const weathers: { weather: Weather, label: string, tip: string, Icon: typeof Sun }[] = [
  { weather: 'sunny', label: 'Sunny', tip: 'Fair weather, with a few clouds', Icon: Sun },
  { weather: 'cloudy', label: 'Cloudy', tip: 'Overcast, with soft light and no shadows', Icon: Cloud },
]

export function Light({ session, state, shortcut = '' }: { session: Session, state: SessionState, shortcut?: string }) {
  return (
    <div className="segmented light" role="group" aria-label="Light">
      {daylights.map(({ daylight, label, tip }) => (
        <button key={daylight} aria-pressed={state.daylight === daylight} onClick={() => session.setDaylight(daylight)} title={`${tip}  ${shortcut}`.trim()}>
          {label}
        </button>
      ))}
    </div>
  )
}

export function Seasons({ session, state }: { session: Session, state: SessionState }) {
  return (
    <div className="segmented light seasons" role="group" aria-label="Season">
      {seasons.map(({ season, label, tip, Icon }) => (
        <button key={season} aria-pressed={state.season === season} onClick={() => session.setSeason(season)} title={tip} aria-label={label}>
          <Icon size={15} />
          <span>{label}</span>
        </button>
      ))}
    </div>
  )
}

export function Weathers({ session, state }: { session: Session, state: SessionState }) {
  return (
    <div className="segmented light" role="group" aria-label="Weather">
      {weathers.map(({ weather, label, tip, Icon }) => (
        <button key={weather} aria-pressed={state.weather === weather} onClick={() => session.setWeather(weather)} title={tip}>
          <Icon size={15} />
          {label}
        </button>
      ))}
    </div>
  )
}

export function TimeOfDay({ session, state }: { session: Session, state: SessionState }) {
  const { hours } = state.when
  const { sunrise, sunset } = sunTimes(state.place ?? COPENHAGEN, state.season)
  const marks: Mark[] = [
    ...sunrise === null ? [] : [{ at: sunrise, name: 'Sunrise' }],
    ...sunset === null ? [] : [{ at: sunset, name: 'Sunset' }],
  ]

  return (
    <div className="time-of-day">
      <Slider label="Time" value={hours} shown={clock(hours)} min={0} max={24} step={0.25} marks={marks} onInput={session.setDaylight} />
      <div className="segmented light pace" role="group" aria-label="Clock">
        {paces.map(({ pace, label, tip, Icon }) => (
          <button key={pace} aria-pressed={state.pace === pace} onClick={() => session.setPace(pace)} title={tip} aria-label={label}>
            <Icon size={13} />
          </button>
        ))}
      </div>
      <p className="sun-times">
        {sunrise === null || sunset === null ? 'The sun doesn’t set or rise that day' : <>Sunrise {clock(sunrise)}<span>·</span>Sunset {clock(sunset)}</>}
      </p>
    </div>
  )
}
