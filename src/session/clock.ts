import type { When } from '../viewer/sun'

export type Pace = 'paused' | 'normal' | 'fast'

const HOURS_PER_SECOND: Record<Pace, number> = { paused: 0, normal: 24 / 3600, fast: 1 }
const NIGHT_PACE = 4
const NIGHT_BELOW = -6
const LONGEST_FRAME = 0.25

export function startClock(pace: () => Pace, now: () => When, setHours: (hours: number) => void) {
  let at = now().hours
  let seen = at
  let last = performance.now()

  let frame = requestAnimationFrame(function tick(time) {
    const seconds = Math.min((time - last) / 1000, LONGEST_FRAME)
    last = time
    const when = now()
    if (when.hours !== seen) at = when.hours
    const night = pace() === 'normal' && when.sun.altitude < NIGHT_BELOW ? NIGHT_PACE : 1
    at = (at + seconds * HOURS_PER_SECOND[pace()] * night) % 24
    const minute = Math.round(at * 60) / 60 % 24
    if (minute !== when.hours) setHours(minute)
    seen = now().hours
    frame = requestAnimationFrame(tick)
  })

  return () => cancelAnimationFrame(frame)
}
