import * as THREE from 'three'

type Picture = string | URL | THREE.Texture

export type FinishSpec = {
  color?: THREE.ColorRepresentation
  gloss?: number
  texture?: { color?: Picture, normal?: Picture, roughness?: Picture }
  size?: number | [width: number, height: number]
  material?: THREE.Material
  note?: string
  facts?: Record<string, string | number>
  links?: Record<string, string>
}

export type Shelf = 'walls' | 'floors'

export type Finish = { name: string, on: Shelf, material: THREE.Material, isPaint: boolean, about: Record<string, unknown> }

const MATT = 7

const loader = new THREE.TextureLoader()

const roughnessOf = (gloss: number) => 1 - (THREE.MathUtils.clamp(gloss, 0, 100) / 100) ** 0.7

async function laid(picture: Picture, [width, height]: [number, number], colorSpace: THREE.ColorSpace) {
  const texture = picture instanceof THREE.Texture ? picture.clone() : await loader.loadAsync(String(picture)).catch(() => { throw new Error(`The picture ${picture} didn’t load.`) })
  texture.colorSpace = colorSpace
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.anisotropy = 8
  texture.repeat.set(1 / width, 1 / height)
  return texture
}

async function materialOf({ color = '#ffffff', gloss = MATT, texture, size }: FinishSpec) {
  if (!texture) return new THREE.MeshStandardMaterial({ color, roughness: roughnessOf(gloss) })
  if (!size) throw new Error('A texture needs its size: how many metres of the real thing the picture shows.')

  const metres: [number, number] = typeof size === 'number' ? [size, size] : size
  const [map, normalMap, roughnessMap] = await Promise.all([
    texture.color ? laid(texture.color, metres, THREE.SRGBColorSpace) : null,
    texture.normal ? laid(texture.normal, metres, THREE.NoColorSpace) : null,
    texture.roughness ? laid(texture.roughness, metres, THREE.NoColorSpace) : null,
  ])
  return new THREE.MeshStandardMaterial({ color, map, normalMap, roughnessMap, roughness: roughnessMap ? 1 : roughnessOf(gloss) })
}

async function finish(on: Shelf, kind: string, name: string, spec: FinishSpec): Promise<Finish> {
  if (!spec.material && !spec.texture && spec.color === undefined) throw new Error(`The finish “${name}” needs a color, a texture or a material.`)

  const material = spec.material ?? await materialOf(spec).catch(({ message }) => { throw new Error(`The finish “${name}” can’t be made. ${message}`) })
  const facts = { ...(spec.gloss !== undefined && { Gloss: spec.gloss }), ...spec.facts }
  return { name, on, material, isPaint: kind === 'Paint' && !spec.material && !spec.texture, about: { kind, note: spec.note, facts, links: spec.links } }
}

export async function finishes(sides: Partial<Record<Shelf, Record<string, Record<string, FinishSpec>>>>) {
  const { walls = {}, floors = {}, ...rest } = sides
  const [stray] = Object.keys(rest)
  if (stray) throw new Error(`finishes takes walls and floors, not “${stray}”. Put it under one of them, by kind and then by name.`)

  return Promise.all(Object.entries({ walls, floors }).flatMap(([on, kinds]) => {
    const named = Object.entries(kinds).flatMap(([kind, specs]) => Object.entries(specs).map(([name, spec]) => ({ kind, name, spec })))
    const twice = named.find(({ name }, index) => named.findIndex(other => other.name === name) !== index)
    if (twice) throw new Error(`“${twice.name}” is under ${on} twice. Give each finish its own name.`)
    return named.map(({ kind, name, spec }) => finish(on as Shelf, kind, name, spec))
  }))
}
