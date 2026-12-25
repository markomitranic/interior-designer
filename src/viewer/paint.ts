import * as THREE from 'three'
import type { Finish as Made, Shelf } from '../kit/finishes'
import type { Surface } from '../kit/parts'
import type { Paint } from '../studio/layout'
import { aboutOf, type About } from './about'

export type Finish = { name: string, on: Shelf, about: About, tone: string, swatch: string }

type Looks = THREE.Mesh['material']

type Patch = Surface & { on: Shelf, mesh: THREE.Mesh, slot: number }

type Trial = { names: string[], finish: string | null }

const SAMPLE = { metres: 1.2, pixels: 240 }

const samples = new WeakMap<THREE.Material, Pick<Finish, 'swatch' | 'tone'>>()

const isMade = (value: unknown): value is Made[] => Array.isArray(value) && value.every(finish => finish?.material?.isMaterial && finish.about)

function coatOver(under: THREE.Material, { material }: Made) {
  const { color, roughness } = material as THREE.MeshStandardMaterial
  if (!(under as THREE.MeshStandardMaterial).isMeshStandardMaterial) return material

  const coat = under.clone() as THREE.MeshStandardMaterial
  return Object.assign(coat, { color: color.clone(), roughness, metalness: 0, map: null, roughnessMap: null, metalnessMap: null, vertexColors: false })
}

function drawnOn(size: number, draw: (pen: CanvasRenderingContext2D) => void) {
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size })
  const pen = canvas.getContext('2d')!
  pen.imageSmoothingQuality = 'high'
  draw(pen)
  return { canvas, pen }
}

function sampleOf(material: THREE.Material) {
  const known = samples.get(material)
  if (known) return known

  const { color, map } = material as THREE.MeshStandardMaterial
  const picture = map?.image as CanvasImageSource | undefined

  const { canvas } = drawnOn(SAMPLE.pixels, pen => {
    pen.fillStyle = `#${(color ?? new THREE.Color('#ffffff')).getHexString()}`
    pen.fillRect(0, 0, SAMPLE.pixels, SAMPLE.pixels)
    if (!map || !picture || 'data' in picture) return

    pen.globalCompositeOperation = 'multiply'
    const width = SAMPLE.pixels / (SAMPLE.metres * map.repeat.x)
    const height = SAMPLE.pixels / (SAMPLE.metres * map.repeat.y)
    for (let x = 0; x < SAMPLE.pixels; x += width) for (let y = 0; y < SAMPLE.pixels; y += height) pen.drawImage(picture, x, y, width, height)
  })

  const [red, green, blue] = drawnOn(1, pen => pen.drawImage(canvas, 0, 0, 1, 1)).pen.getImageData(0, 0, 1, 1).data
  const sample = { swatch: canvas.toDataURL('image/webp', 0.9), tone: `rgb(${red}, ${green}, ${blue})` }
  if (!map || picture) samples.set(material, sample)
  return sample
}

const isSame = (one: Trial | null, other: Trial | null) =>
  one?.finish === other?.finish && one?.names.join('\n') === other?.names.join('\n')

function patchesOf(object: THREE.Object3D): Patch[] {
  const { paintable } = object.userData
  if (Array.isArray(paintable)) return (paintable as (Surface | string)[]).map((surface, slot) => ({ ...(typeof surface === 'string' ? { name: surface, whole: surface, room: null } : surface), on: 'walls', mesh: object as THREE.Mesh, slot }))
  if (!object.name) return []

  const on: Shelf = paintable === 'floor' ? 'floors' : 'walls'
  const patches: Patch[] = []
  object.traverse(node => {
    const mesh = node as THREE.Mesh
    if (mesh.isMesh) patches.push(...[mesh.material].flat().map((_, slot) => ({ name: object.name, whole: object.name, room: null, on, mesh, slot })))
  })
  return patches
}

export function createPaint() {
  let finishes: Made[] = []
  let patches: Patch[] = []
  let paint: Paint = {}
  let trial: Trial | null = null
  let settled: Trial | null = null
  let isWorn = false
  const bare = new Map<THREE.Mesh, Looks>()
  const coats = new Map<Made, Map<THREE.Material, THREE.Material>>()

  function load(model: THREE.Object3D, counts: (object: THREE.Object3D) => boolean) {
    const offered = model.userData.finishes ?? []
    finishes = isMade(offered) ? offered : []
    patches = []
    bare.clear()
    coats.clear()
    trial = settled = null
    isWorn = false

    model.traverse(object => {
      if (object.userData.paintable && counts(object)) patches.push(...patchesOf(object))
    })
    for (const { mesh } of patches) bare.set(mesh, mesh.material)
    return isMade(offered)
  }

  const finishFor = (name: string | null, on: Shelf) => finishes.find(finish => finish.name === name && finish.on === on)

  function coat(finish: Made, under: THREE.Material) {
    if (!finish.isPaint) return finish.material
    const made = coats.get(finish) ?? new Map<THREE.Material, THREE.Material>()
    const material = made.get(under) ?? coatOver(under, finish)
    coats.set(finish, made.set(under, material))
    return material
  }

  const chosenFor = ({ name, whole }: Surface) => paint[name] ?? paint[whole] ?? null

  function wear() {
    isWorn = true
    const looks = new Map([...bare].map(([mesh, material]) => [mesh, [material].flat()]))
    for (const patch of patches) {
      const finish = finishFor(trial?.names.includes(patch.name) ? trial.finish : chosenFor(patch), patch.on)
      const materials = looks.get(patch.mesh)!
      if (finish) materials[patch.slot] = coat(finish, materials[patch.slot])
    }
    for (const [mesh, material] of bare) mesh.material = Array.isArray(material) ? looks.get(mesh)! : looks.get(mesh)![0]
  }

  function apply(next: Paint) {
    paint = next
    settled = trial ?? settled
    trial = null
    wear()
  }

  const isNew = (next: Trial | null) => !isSame(next, trial ?? settled)

  function tryOn(next: Trial | null) {
    settled = null
    trial = next
    wear()
  }

  function bareAgain() {
    if (isWorn) for (const [mesh, material] of bare) mesh.material = material
    isWorn = false
  }

  function surfaceAt(hit: THREE.Intersection, direction: THREE.Vector3, on: Shelf) {
    const mesh = hit.object as THREE.Mesh
    const isLid = mesh.userData.solid === true && hit.face!.normal.clone().transformDirection(mesh.matrixWorld).dot(direction) > 0
    if (isLid) return null

    const slot = Array.isArray(mesh.material) ? hit.face!.materialIndex : 0
    return patches.find(patch => patch.mesh === mesh && patch.slot === slot && patch.on === on) ?? null
  }

  const inRoomOf = ({ name, room }: Surface) => room ? [...new Set(patches.filter(patch => patch.room === room).map(patch => patch.name))] : [name]

  function painted(names: string[], finish: string | null): Paint {
    const known = patches.flatMap(patch => {
      const chosen = names.includes(patch.name) ? finish : chosenFor(patch)
      return chosen === null ? [] : [[patch.name, chosen] as const]
    })
    const covered = new Set(patches.flatMap(({ name, whole }) => [name, whole]))
    const strays = Object.entries(paint).filter(([name]) => !covered.has(name))
    return Object.fromEntries([...strays, ...known])
  }

  function misfits() {
    return Object.entries(paint).flatMap(([name, finish]) => {
      const surface = patches.find(patch => patch.name === name || patch.whole === name)
      if (!surface) return [`layout.json paints “${name}”, but nothing paintable in the model has that name. The names are under surfaces in this file.`]
      return finishFor(finish, surface.on) ? [] : [`layout.json paints “${name}” with “${finish}”, but there is no such finish for ${surface.on}. The names are under finishes in this file.`]
    })
  }

  function surfaces() {
    const found = new Map<string, { on: Shelf, finish: string | null, box: THREE.Box3 }>()
    const corner = new THREE.Vector3()

    for (const patch of patches) {
      const { geometry, matrixWorld } = patch.mesh
      const { index, attributes: { position } } = geometry
      const surface = found.get(patch.name) ?? { on: patch.on, finish: chosenFor(patch), box: new THREE.Box3() }
      const group = geometry.groups.find(({ materialIndex }) => materialIndex === patch.slot)
      const { start, count } = Array.isArray(patch.mesh.material) && group ? group : { start: 0, count: (index ?? position).count }

      for (let at = start; at < start + count; at++) surface.box.expandByPoint(corner.fromBufferAttribute(position, index ? index.getX(at) : at).applyMatrix4(matrixWorld))
      found.set(patch.name, surface)
    }
    return [...found].map(([name, surface]) => ({ name, ...surface }))
  }

  return {
    load,
    apply,
    isNew,
    tryOn,
    bareAgain,
    surfaceAt,
    inRoomOf,
    painted,
    misfits,
    surfaces,
    wear,
    materials: () => [...finishes.map(({ material }) => material), ...[...coats.values()].flatMap(made => [...made.values()]), ...[...bare.values()].flat()],
    finishes: (): Finish[] => finishes.map(({ name, on, about, material }) => ({ name, on, about: aboutOf({ userData: { about } }), ...sampleOf(material) })),
  }
}
