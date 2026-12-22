import type { Object3D } from 'three'

export type About = {
  kind: string | null
  note: string | null
  facts: [label: string, value: string][]
  links: [label: string, url: string][]
}

const textOf = (value: unknown) => typeof value === 'string' && value.trim() ? value.trim() : null

const entriesOf = (value: unknown) => value && typeof value === 'object' && !Array.isArray(value) ? Object.entries(value) : []

export function aboutOf(object: Object3D): About {
  const about = Object(object.userData.about)

  return {
    kind: textOf(about.kind),
    note: textOf(about.note),
    facts: entriesOf(about.facts).map(([label, value]) => [label, String(value)]),
    links: entriesOf(about.links).filter((entry): entry is [string, string] => /^https?:\/\//.test(String(entry[1]))),
  }
}
