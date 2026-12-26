import * as THREE from 'three'

export type Field = { label: string } & (
  | { type: 'toggle', default: boolean }
  | { type: 'range', default: number, min: number, max: number, step?: number, unit?: string }
  | { type: 'select', default: string, options: readonly string[] }
  | { type: 'color', default: string }
  | { type: 'text', default: string }
)

export type Fields = Record<string, Field>

export type Value = Field['default']

export type Props = Record<string, Value>

type Taken<Chosen> =
  Chosen extends { type: 'toggle' } ? boolean
    : Chosen extends { type: 'range' } ? number
      : Chosen extends { type: 'select', options: readonly (infer Option)[] } ? Option
        : string

export type PropsOf<Wanted extends Fields> = { [Key in keyof Wanted]: Taken<Wanted[Key]> }

type Build = (props: Props) => THREE.Object3D

type Made = { props: Props, built: THREE.Object3D }

type Recipe = { fields: Fields, build: Build, plain: Made, worn: Made, last: Made | null }

const recipes = new WeakMap<THREE.Object3D, Recipe>()

const takes: Record<Field['type'], string> = {
  toggle: 'true or false',
  range: 'a number from its min to its max',
  select: 'one of its options',
  color: 'a colour like “#c8a26b”',
  text: 'a text',
}

function fits(field: Field, value: unknown) {
  switch (field.type) {
    case 'toggle': return typeof value === 'boolean'
    case 'range': return typeof value === 'number' && value >= field.min && value <= field.max
    case 'select': return typeof value === 'string' && Array.isArray(field.options) && field.options.includes(value)
    case 'color': return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
    case 'text': return typeof value === 'string'
  }
}

function check(fields: Fields) {
  for (const [key, field] of Object.entries(fields)) {
    if (!fits(field, field.default)) throw new Error(`The default of the field “${key}” must be ${takes[field.type]}.`)
  }
}

const filled = (fields: Fields, props: Props): Props =>
  Object.fromEntries(Object.entries(fields).map(([key, field]) => [key, fits(field, props[key]) ? props[key] : field.default]))

function make(build: Build, props: Props): Made {
  const built = build({ ...props })
  if (built.parent) throw new Error('The function given to adjustable must make a new object every time it runs.')
  return { props, built }
}

export const keysOf = <Kept extends object>(list: Kept) => Object.keys(list) as Extract<keyof Kept, string>[]

export function adjustable<const Wanted extends Fields>(fields: Wanted, typed: (props: PropsOf<Wanted>) => THREE.Object3D) {
  const build = typed as Build
  check(fields)
  const plain = make(build, filled(fields, {}))
  const { built } = plain

  const object = new THREE.Group()
  object.name = built.name
  object.userData = { type: 'fixture', ...built.userData }
  recipes.set(object, { fields, build, plain, worn: plain, last: null })
  wear(object, built)
  return object
}

function wear(object: THREE.Object3D, built: THREE.Object3D) {
  built.name = ''
  delete built.userData.level
  object.add(built)
}

export function rememberSettings(object: THREE.Object3D) {
  const recipe = recipes.get(object)
  const worn = recipe?.worn

  return () => {
    if (!recipe || !worn || recipe.worn === worn) return
    recipe.last = recipe.worn
    recipe.worn = worn
    recipe.last.built.removeFromParent()
    wear(object, worn.built)
  }
}

function geometriesOf(object: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>()
  object.traverse(node => {
    const { geometry } = node as THREE.Mesh
    if (geometry) geometries.add(geometry)
  })
  return geometries
}

export const builtOf = (object: THREE.Object3D) => recipes.get(object)?.worn.built ?? null

export const isAdjustable = (object: THREE.Object3D) => recipes.has(object)

export const fieldsOf = (object: THREE.Object3D) => recipes.get(object)?.fields ?? null

export const propsOf = (object: THREE.Object3D) => recipes.get(object)?.worn.props ?? null

export function another(object: THREE.Object3D, last?: THREE.Object3D) {
  const recipe = recipes.get(object)
  if (!recipe) return object.clone(true)
  const { fields, build } = recipe
  const before = last && recipes.get(last)
  const copy = before?.build === build && before.fields === fields ? last! : adjustable(fields, build)
  return copy.copy(object, false)
}

export function discard(object: THREE.Object3D) {
  if (isAdjustable(object)) geometriesOf(object).forEach(geometry => geometry.dispose())
}

export function adjust(object: THREE.Object3D, wanted: Props = {}): string[] {
  const recipe = recipes.get(object)
  if (!recipe) return []

  const { fields, build, plain, worn, last } = recipe
  const misfits = Object.entries(wanted).flatMap(([key, value]) => {
    if (!Object.hasOwn(fields, key)) return [`layout.json sets “${key}” on “${object.name}”, which has no such field.`]
    return fits(fields[key], value) ? [] : [`layout.json sets “${key}” on “${object.name}” to ${JSON.stringify(value)}, but it must be ${takes[fields[key].type]}.`]
  })

  const props = filled(fields, wanted)
  const isWanted = (made: Made | null) => made !== null && Object.keys(fields).every(key => props[key] === made.props[key])
  if (isWanted(worn)) return misfits

  try {
    const next = [last, plain].find(isWanted) ?? make(build, props)
    const kept = geometriesOf(next.built)
    worn.built.removeFromParent()
    for (const made of [worn, last]) if (made) geometriesOf(made.built).forEach(geometry => { if (!kept.has(geometry)) geometry.dispose() })
    wear(object, next.built)
    Object.assign(recipe, { worn: next, last: null })
    return misfits
  } catch (thrown) {
    console.error(thrown)
    return [...misfits, `“${object.name}” can’t be built with ${JSON.stringify(props)}: ${thrown instanceof Error ? thrown.message : String(thrown)}`]
  }
}
