import * as THREE from 'three'
import type { Surface } from '../kit/parts'
import type { Paint } from '../studio/layout'
import { aboutOf, type About } from './about'

export type Finish = { name: string, about: About, tone: string, swatch: string }

type Looks = THREE.Mesh['material']

type Patch = Surface & { mesh: THREE.Mesh, slot: number }

type Trial = { names: string[], finish: string | null }

const SAMPLE = { metres: 1.2, pixels: 240 }

const isMaterial = (value: unknown): value is THREE.Material => (value as THREE.Material)?.isMaterial === true

function drawnOn(size: number, draw: (pen: CanvasRenderingContext2D) => void) {
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size })
  const pen = canvas.getContext('2d')!
  pen.imageSmoothingQuality = 'high'
  draw(pen)
  return { canvas, pen }
}

function sampleOf(material: THREE.Material) {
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
  return { swatch: canvas.toDataURL('image/webp', 0.9), tone: `rgb(${red}, ${green}, ${blue})` }
}

const isSame = (one: Trial | null, other: Trial | null) =>
  one?.finish === other?.finish && one?.names.join('\n') === other?.names.join('\n')

function patchesOf(object: THREE.Object3D): Patch[] {
  const { paintable } = object.userData
  if (Array.isArray(paintable)) return (paintable as (Surface | string)[]).map((surface, slot) => ({ ...(typeof surface === 'string' ? { name: surface, whole: surface, room: null } : surface), mesh: object as THREE.Mesh, slot }))
  if (paintable !== true || !object.name) return []

  const patches: Patch[] = []
  object.traverse(node => {
    const mesh = node as THREE.Mesh
    if (mesh.isMesh) patches.push(...[mesh.material].flat().map((_, slot) => ({ name: object.name, whole: object.name, room: null, mesh, slot })))
  })
  return patches
}

export function createPaint() {
  let finishes = new Map<string, THREE.Material>()
  let patches: Patch[] = []
  let paint: Paint = {}
  let trial: Trial | null = null
  let settled: Trial | null = null
  const bare = new Map<THREE.Mesh, Looks>()

  function load(model: THREE.Object3D, counts: (object: THREE.Object3D) => boolean) {
    const offered = Object.entries(Object(model.userData.finishes))
    finishes = new Map(offered.filter((entry): entry is [string, THREE.Material] => isMaterial(entry[1])))
    patches = []
    bare.clear()
    trial = settled = null

    model.traverse(object => {
      if (object.userData.paintable && counts(object)) patches.push(...patchesOf(object))
    })
    for (const { mesh } of patches) bare.set(mesh, mesh.material)
    return offered.filter(([, material]) => !isMaterial(material)).map(([name]) => name)
  }

  const chosenFor = ({ name, whole }: Surface) => paint[name] ?? paint[whole] ?? null

  function wear() {
    const looks = new Map([...bare].map(([mesh, material]) => [mesh, [material].flat()]))
    for (const patch of patches) {
      const finish = trial?.names.includes(patch.name) ? trial.finish : chosenFor(patch)
      const material = finish === null ? undefined : finishes.get(finish)
      if (material) looks.get(patch.mesh)![patch.slot] = material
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
    for (const [mesh, material] of bare) mesh.material = material
  }

  function surfaceAt(hit: THREE.Intersection, direction: THREE.Vector3) {
    const mesh = hit.object as THREE.Mesh
    const isLid = mesh.userData.solid === true && hit.face!.normal.clone().transformDirection(mesh.matrixWorld).dot(direction) > 0
    if (isLid) return null

    const slot = Array.isArray(mesh.material) ? hit.face!.materialIndex : 0
    return patches.find(patch => patch.mesh === mesh && patch.slot === slot) ?? null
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
    const covered = new Set(patches.flatMap(({ name, whole }) => [name, whole]))
    return Object.entries(paint).flatMap(([name, finish]) => [
      ...covered.has(name) ? [] : [`layout.json paints “${name}”, but nothing paintable in the model has that name. The names are under surfaces in this file.`],
      ...finishes.has(finish) ? [] : [`layout.json paints “${name}” with “${finish}”, which isn’t in userData.finishes of the model.`],
    ])
  }

  function surfaces() {
    const found = new Map<string, { finish: string | null, box: THREE.Box3 }>()
    const corner = new THREE.Vector3()

    for (const patch of patches) {
      const { geometry, matrixWorld } = patch.mesh
      const { index, attributes: { position } } = geometry
      const surface = found.get(patch.name) ?? { finish: chosenFor(patch), box: new THREE.Box3() }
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
    materials: () => [...finishes.values()],
    finishes: (): Finish[] => [...finishes].map(([name, material]) => ({ name, about: aboutOf(material), ...sampleOf(material) })),
  }
}
