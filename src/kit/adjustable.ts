import * as THREE from 'three'

export type Field = { label: string } & (
  | { type: 'toggle', default: boolean }
  | { type: 'range', default: number, min: number, max: number, step?: number, unit?: string }
  | { type: 'select', default: string, options: string[] }
  | { type: 'color', default: string }
  | { type: 'text', default: string }
)

export type Fields = Record<string, Field>

export type Value = Field['default']

export type Props = Record<string, Value>

type Build = (props: Props) => THREE.Object3D

type Recipe = { fields: Fields, build: Build, props: Props, built: THREE.Object3D }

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
    if (!Object.hasOwn(takes, field.type)) throw new Error(`The field “${key}” has the type “${field.type}”, but a type is one of ${Object.keys(takes).join(', ')}.`)
    if (!field.label) throw new Error(`The field “${key}” needs a label, the words the person reads.`)
    if (!fits(field, field.default)) throw new Error(`The default of the field “${key}” must be ${takes[field.type]}.`)
  }
}

const filled = (fields: Fields, props: Props): Props =>
  Object.fromEntries(Object.entries(fields).map(([key, field]) => [key, fits(field, props[key]) ? props[key] : field.default]))

function make(build: Build, props: Props) {
  const built = build({ ...props })
  if (!built?.isObject3D) throw new Error('The function given to adjustable must return a THREE.Object3D. It can’t be async: load files at the top of the module.')
  if (built.parent) throw new Error('The function given to adjustable must make a new object every time it runs.')
  return built
}

export function adjustable(fields: Fields, build: Build) {
  check(fields)
  const props = filled(fields, {})
  const built = make(build, props)

  const object = new THREE.Group()
  object.name = built.name
  object.userData = { type: 'fixture', ...built.userData }
  recipes.set(object, { fields, build, props, built })
  wear(object, built)
  return object
}

function wear(object: THREE.Object3D, built: THREE.Object3D) {
  built.name = ''
  delete built.userData.level
  object.add(built)
}

function geometriesOf(object: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>()
  object.traverse(node => {
    const { geometry } = node as THREE.Mesh
    if (geometry) geometries.add(geometry)
  })
  return geometries
}

export const builtOf = (object: THREE.Object3D) => recipes.get(object)?.built ?? null

export const isAdjustable = (object: THREE.Object3D) => recipes.has(object)

export const fieldsOf = (object: THREE.Object3D) => recipes.get(object)?.fields ?? null

export const propsOf = (object: THREE.Object3D) => recipes.get(object)?.props ?? null

export function another(object: THREE.Object3D) {
  const recipe = recipes.get(object)
  return recipe ? adjustable(recipe.fields, recipe.build).copy(object, false) : object.clone(true)
}

export function discard(object: THREE.Object3D) {
  if (isAdjustable(object)) geometriesOf(object).forEach(geometry => geometry.dispose())
}

export function adjust(object: THREE.Object3D, wanted: Props = {}): string[] {
  const recipe = recipes.get(object)
  if (!recipe) return []

  const { fields, build, built } = recipe
  const misfits = Object.entries(wanted).flatMap(([key, value]) => {
    if (!Object.hasOwn(fields, key)) return [`layout.json sets “${key}” on “${object.name}”, which has no such field.`]
    return fits(fields[key], value) ? [] : [`layout.json sets “${key}” on “${object.name}” to ${JSON.stringify(value)}, but it must be ${takes[fields[key].type]}.`]
  })

  const props = filled(fields, wanted)
  if (Object.keys(fields).every(key => props[key] === recipe.props[key])) return misfits

  try {
    const next = make(build, props)
    const kept = geometriesOf(next)
    built.removeFromParent()
    geometriesOf(built).forEach(geometry => { if (!kept.has(geometry)) geometry.dispose() })
    wear(object, next)
    recipes.set(object, { fields, build, props, built: next })
    return misfits
  } catch (thrown) {
    console.error(thrown)
    return [...misfits, `“${object.name}” can’t be built with ${JSON.stringify(props)}: ${thrown instanceof Error ? thrown.message : String(thrown)}`]
  }
}
