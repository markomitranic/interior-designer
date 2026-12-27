import type * as THREE from 'three'
import type { Finish } from './finishes'
import type { Surface } from './parts'

export const types = ['wall', 'roof', 'fixture', 'backdrop'] as const

export const holders = ['floor', 'surface', 'wall', 'ceiling'] as const

export type Type = typeof types[number]

export type HeldBy = typeof holders[number]

export type About = {
  kind?: string
  note?: string
  facts?: Record<string, string | number>
  links?: Record<string, string>
}

export type Season = 'spring' | 'summer' | 'autumn' | 'winter'

export type Weather = 'sunny' | 'cloudy'

export type Place = { latitude: number, longitude: number, north: number, timeZone: string }

export type SkyPosition = { altitude: number, bearing: number }

export type When = { season: Season, weather: Weather, hours: number, date: Date, sun: SkyPosition, moon: SkyPosition & { lit: number }, dark: boolean }

export type ObjectFlags = {
  type?: Type
  heldBy?: HeldBy
  about?: About
  level?: number
  levelName?: string
  paintable?: boolean | 'floor' | (string | Surface)[]
  finishes?: Finish[]
  shadow?: boolean
  solid?: boolean
  aside?: boolean
  opening?: boolean
  decision?: string
  option?: string
  todo?: string
  place?: Place
  time?: (when: When, object: THREE.Object3D) => void
}

export type MaterialFlags = {
  mirror?: boolean
  play?: (seconds: number) => void
}
