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
}

export type MaterialFlags = {
  mirror?: boolean
  evening?: string
  play?: (seconds: number) => void
}
