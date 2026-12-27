import { useEffect, useRef, useState } from 'react'
import { Cloud, Flower2, Leaf, Moon, Pause, Play, Snowflake, Sun, SunMoon } from 'lucide-react'
import type { Session, SessionState } from '../session/session'
import { clock, COPENHAGEN, sunTimes, type Daylight, type Season, type Weather } from '../viewer/sun'
import { Slider, type Mark } from './Slider'
import './Light.css'

const HOURS_PER_SECOND = 1

const daylights: { daylight: Daylight, label: string, tip: string, Icon: typeof Sun }[] = [
  { daylight: 'auto', label: 'Auto', tip: 'Follows your system', Icon: SunMoon },
  { daylight: 'day', label: 'Day', tip: 'Day, at 11:00', Icon: Sun },
  { daylight: 'evening', label: 'Evening', tip: 'Evening, an hour after sunset', Icon: Moon },
]

const seasons: { season: Season, label: string, tip: string, Icon: typeof Sun }[] = [
  { season: 'spring', label: 'Spring', tip: 'Spring, 20 March', Icon: Flower2 },
  { season: 'summer', label: 'Summer', tip: 'Summer, 21 June', Icon: Sun },
  { season: 'autumn', label: 'Autumn', tip: 'Autumn, 22 September', Icon: Leaf },
  { season: 'winter', label: 'Winter', tip: 'Winter, 21 December', Icon: Snowflake },
]

const weathers: { weather: Weather, label: string, tip: string, Icon: typeof Sun }[] = [
  { weather: 'sunny', label: 'Sunny', tip: 'Fair weather, with a few clouds', Icon: Sun },
  { weather: 'cloudy', label: 'Cloudy', tip: 'Overcast, with soft light and no shadows', Icon: Cloud },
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

function usePlaying(session: Session, hours: number) {
  const [playing, setPlaying] = useState(false)
  const from = useRef(hours)

  useEffect(() => {
    if (!playing) return
    let at = from.current
    let last = performance.now()
    let shown = session.store.get().daylight
    let frame = requestAnimationFrame(function step(now) {
      if (session.store.get().daylight !== shown) return setPlaying(false)
      at = (at + (now - last) / 1000 * HOURS_PER_SECOND) % 24
      last = now
      shown = Math.round(at * 60) / 60
      session.setDaylight(shown)
      frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [playing, session])

  const toggle = () => {
    from.current = hours
    setPlaying(!playing)
  }

  return { playing, toggle }
}

export function TimeOfDay({ session, state }: { session: Session, state: SessionState }) {
  const { hours } = state.when
  const { playing, toggle } = usePlaying(session, hours)
  const { sunrise, sunset } = sunTimes(state.place ?? COPENHAGEN, state.season)
  const marks: Mark[] = [
    ...sunrise === null ? [] : [{ at: sunrise, name: 'Sunrise' }],
    ...sunset === null ? [] : [{ at: sunset, name: 'Sunset' }],
  ]

  return (
    <div className="time-of-day">
      <button className="icon-button small" aria-pressed={playing} onClick={toggle} title={playing ? 'Pause' : 'Play the day'} aria-label={playing ? 'Pause' : 'Play'}>
        {playing ? <Pause size={14} /> : <Play size={14} />}
      </button>
      <Slider label="Time" value={hours} shown={clock(hours)} min={0} max={24} step={0.25} marks={marks} onInput={session.setDaylight} />
      <p className="sun-times">
        {sunrise === null || sunset === null ? 'The sun doesn’t set or rise that day' : <>Sunrise {clock(sunrise)}<span>·</span>Sunset {clock(sunset)}</>}
      </p>
    </div>
  )
}
