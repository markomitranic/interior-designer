import { getMoonIllumination, getMoonPosition, getPosition, getTimes } from 'suncalc'

import type { Place, Season, SkyPosition, Weather, When } from '../kit/flags'

export type { Place, Season, Weather, When }

export const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const satisfies Season[]

export const WEATHERS = ['sunny', 'cloudy'] as const satisfies Weather[]

export type Daylight = 'auto' | 'dawn' | 'day' | 'dusk' | 'evening' | number

export const COPENHAGEN: Place = { latitude: 55.676, longitude: 12.568, north: 0, timeZone: 'Europe/Copenhagen' }

const DAYS: Record<Season, [month: number, day: number]> = {
  spring: [3, 20],
  summer: [6, 21],
  autumn: [9, 22],
  winter: [12, 21],
}

const YEAR = 2026
const DAY_AT = 11
const FROM_THE_HORIZON = 0.5
const DAWN_WITHOUT_SUNRISE = 6
const DUSK_WITHOUT_SUNSET = 18
const EVENING_AFTER_SUNSET = 1
const EVENING_WITHOUT_SUNSET = 20
const HOUR = 3_600_000

const degrees = (radians: number) => radians * 180 / Math.PI

function offsetAt(time: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(time)
  const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find(found => found.type === type)?.value)
  return Date.UTC(part('year'), part('month') - 1, part('day'), part('hour'), part('minute')) - Math.floor(time / 60_000) * 60_000
}

const midnight = ({ timeZone }: Place, season: Season) => {
  const [month, day] = DAYS[season]
  const clock = Date.UTC(YEAR, month - 1, day)
  return clock - offsetAt(clock + 12 * HOUR, timeZone)
}

const dateAt = (place: Place, season: Season, hours: number) => new Date(midnight(place, season) + hours * HOUR)

const hoursOf = (place: Place, season: Season, date: Date) => (date.getTime() - midnight(place, season)) / HOUR

const toSky = ({ altitude, azimuth }: { altitude: number, azimuth: number }): SkyPosition => ({ altitude: degrees(altitude), bearing: (degrees(azimuth) + 540) % 360 })

export function sunTimes(place: Place, season: Season) {
  const { sunrise, sunset } = getTimes(dateAt(place, season, 12), place.latitude, place.longitude)
  const valid = (date: Date) => Number.isFinite(date.getTime()) ? hoursOf(place, season, date) : null
  return { sunrise: valid(sunrise), sunset: valid(sunset) }
}

const toTheMinute = (hours: number) => Math.round(hours * 60) / 60

export function hoursFor(daylight: Exclude<Daylight, 'auto'>, place: Place, season: Season) {
  if (typeof daylight === 'number') return daylight
  if (daylight === 'day') return DAY_AT
  const { sunrise, sunset } = sunTimes(place, season)
  if (daylight === 'dawn') return toTheMinute(sunrise === null ? DAWN_WITHOUT_SUNRISE : sunrise + FROM_THE_HORIZON)
  if (daylight === 'dusk') return toTheMinute(sunset === null ? DUSK_WITHOUT_SUNSET : sunset - FROM_THE_HORIZON)
  return sunset === null ? EVENING_WITHOUT_SUNSET : Math.round((sunset + EVENING_AFTER_SUNSET) * 4) / 4
}

export function whenAt(place: Place, season: Season, hours: number, weather: Weather = 'sunny'): When {
  const date = dateAt(place, season, hours)
  const sun = toSky(getPosition(date, place.latitude, place.longitude))
  const moon = toSky(getMoonPosition(date, place.latitude, place.longitude))
  return { season, weather, hours, date, sun, moon: { ...moon, lit: getMoonIllumination(date).fraction }, dark: sun.altitude < 0 }
}

export const clock = (hours: number) => {
  const minutes = Math.round((((hours % 24) + 24) % 24) * 60)
  return `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

export function hoursIn(text: string) {
  const found = /^(\d{1,2}):(\d{2})$/.exec(text)
  if (!found) return null
  const [hours, minutes] = [Number(found[1]), Number(found[2])]
  return hours < 24 && minutes < 60 ? hours + minutes / 60 : null
}

export function daylightOf(light: string | undefined): Exclude<Daylight, 'auto'> | null {
  if (light === undefined || light === 'day') return 'day'
  if (light === 'dawn' || light === 'dusk' || light === 'evening') return light
  return hoursIn(light)
}

export function placeOf(place: Place | undefined) {
  if (!place) return COPENHAGEN
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: place.timeZone })
    return place
  } catch {
    console.error(`userData.place has a timeZone “${place.timeZone}” the browser doesn’t know, so the sun stands as in Copenhagen. Use a name like “Europe/Copenhagen”.`)
    return COPENHAGEN
  }
}
