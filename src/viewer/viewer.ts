import * as THREE from 'three'
import { pointerOf } from '../dom'
import type { Layout, Placement } from '../studio/layout'
import { createArrange } from './arrange'
import { createAside } from './aside'
import { inBackdrop, isShown, ownBox } from './bounds'
import { chosenIn, findDecisions, isOption, optionShows, type Choices, type Decision } from './decisions'
import { createFilm } from './film'
import { findLevels, floorOf, followsLevel, levelNames, levelOf, levelShows } from './levels'
import { createNavigation, overviewCamera, planCamera } from './navigation'
import { createStage, type Daylight } from './stage'
import { develop, type Negative } from './develop'
import type { Trace } from './trace'
import { createWalls, isClippedAway, type WallMode } from './walls'

export type { Choices, Daylight, Decision, WallMode }

export type Photo = 'view' | 'overview' | 'top'

export type Side = 'front' | 'back' | 'left' | 'right' | 'above'

export type Look = {
  object?: string
  from?: Side | THREE.Vector3Tuple
  at?: THREE.Vector3Tuple
  alone?: boolean
  traced?: boolean
}

const sides: Record<Side, THREE.Vector3Tuple> = {
  front: [0.35, 0.3, 1],
  back: [-0.35, 0.3, -1],
  left: [-1, 0.3, 0.35],
  right: [1, 0.3, -0.35],
  above: [0, 1, 0.01],
}

const LOOK_LENS = 40

export type Described = {
  name: string
  centre: THREE.Vector3Tuple
  size: THREE.Vector3Tuple
  level?: number
  wall?: true
}


const SETTLE_FRAMES = 32

const PHOTO_FRAMES = 8
const SCREENSHOT_SAMPLES = 128
const LOOK_SAMPLES = 72
const SCREENSHOT_MAX = { width: 1920, height: 1080 }
const LOOK_MAX = { width: 1280, height: 1280 }

type Watch = Pick<Trace, 'onProgress' | 'signal'> & { canvas?: HTMLCanvasElement }
type TraceOptions = { maxSize: { width: number, height: number }, type?: string }

const round = (value: number) => Math.round(value * 1000) / 1000

const toPicture = (print: HTMLCanvasElement, type: string | undefined, quality: number) =>
  new Promise<Blob>((resolve, reject) => print.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not take a picture.')), type, quality))

const metres = ({ x, y, z }: THREE.Vector3): THREE.Vector3Tuple => [round(x), round(y), round(z)]

const ROOM = new THREE.Box3(new THREE.Vector3(-2, 0, -2), new THREE.Vector3(2, 2.5, 2))

const orRoom = (box: THREE.Box3) => box.isEmpty() ? ROOM.clone() : box

const boundsOf = (object: THREE.Object3D) => orRoom(new THREE.Box3().setFromObject(object))

function modelBounds(root: THREE.Object3D, visibleOnly = true) {
  const box = new THREE.Box3()
  const add = (node: THREE.Object3D) => {
    if ((node as THREE.Mesh).isMesh && !inBackdrop(node)) box.expandByObject(node)
  }

  if (visibleOnly) root.traverseVisible(add)
  else root.traverse(add)
  return orRoom(box)
}

function release(root: THREE.Object3D) {
  root.traverse(node => {
    const mesh = node as THREE.Mesh
    mesh.geometry?.dispose()

    for (const material of [mesh.material].flat()) {
      if (!material) continue
      for (const value of Object.values(material)) if ((value as THREE.Texture)?.isTexture) (value as THREE.Texture).dispose()
      material.dispose()
    }
  })
}

export function createViewer(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true })
  let stale = true
  const invalidate = () => { stale = true }

  const stage = createStage(renderer, invalidate)
  const { scene, fit } = stage
  const film = createFilm(renderer, scene)
  const arrangedListeners = new Set<(placements: Record<string, Placement>) => void>()
  const navigation = createNavigation(canvas, event => arrange.claims(event))
  const arrange = createArrange({
    canvas,
    camera: () => navigation.camera(),
    invalidate,
    onArranged: placements => arrangedListeners.forEach(listener => listener(placements)),
  })

  const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1))
  const edgeColour = new THREE.LineBasicMaterial({ color: '#2f6df6', depthTest: false, depthWrite: false, transparent: true })
  const outlines: THREE.LineSegments[] = []

  function outlineFor(index: number) {
    if (outlines[index]) return outlines[index]

    const outline = new THREE.LineSegments(edges, edgeColour)
    outline.matrixAutoUpdate = false
    outline.renderOrder = 10
    outline.visible = false
    scene.add(outline)
    outlines.push(outline)
    return outline
  }

  function wrap(outline: THREE.LineSegments, object: THREE.Object3D) {
    const box = ownBox(object)
    if (box.isEmpty()) return

    const size = box.getSize(new THREE.Vector3()).max(new THREE.Vector3(0.01, 0.01, 0.01))
    const centre = box.getCenter(new THREE.Vector3())
    outline.matrix.copy(object.matrixWorld).multiply(new THREE.Matrix4().compose(centre, new THREE.Quaternion(), size))
  }

  function showOutlines(shown: boolean) {
    outlines.forEach((outline, index) => { outline.visible = shown && index < highlighted.length })
  }

  let model: THREE.Object3D | null = null
  let walls: ReturnType<typeof createWalls> | null = null
  let aside: ReturnType<typeof createAside> | null = null
  let levels: number[] = []
  let level: number | null = null
  let decisions: Decision[] = []
  let choices: Choices = {}
  let wallMode: WallMode = 'cutaway'
  let highlighted: THREE.Object3D[] = []
  let tracing = false
  const frameListeners = new Set<() => void>()

  function clearView(camera: THREE.Camera) {
    walls?.update(camera, wallMode, level, levels[0] ?? null)
    aside?.update(camera)
  }

  function reveal() {
    if (!model) return

    const chosen = chosenIn(decisions, choices)
    model.traverse(object => {
      if (followsLevel(object) || isOption(object)) object.visible = levelShows(object, level) && optionShows(object, chosen)
    })
    clearView(navigation.camera())
    arrange.refresh()
  }

  function render(camera: THREE.Camera) {
    clearView(camera)
    film.render(camera)
  }

  const shown = { camera: null as THREE.Camera | null, place: new THREE.Matrix4(), lens: new THREE.Matrix4(), settling: 0 }

  function moved(camera: THREE.Camera) {
    const still = shown.camera === camera && shown.place.equals(camera.matrixWorld) && shown.lens.equals(camera.projectionMatrix)
    shown.camera = camera
    shown.place.copy(camera.matrixWorld)
    shown.lens.copy(camera.projectionMatrix)
    return !still
  }

  function draw() {
    if (tracing) return
    const camera = navigation.camera()
    camera.updateMatrixWorld()

    if (stale) film.restart()
    if (moved(camera) || stale) shown.settling = SETTLE_FRAMES
    stale = false
    if (shown.settling === 0) return

    shown.settling--
    render(camera)
  }

  function resize() {
    const width = canvas.clientWidth || 1
    const height = canvas.clientHeight || 1
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(width, height, false)
    navigation.resize(width / height)
    invalidate()
  }

  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()

  renderer.setAnimationLoop(now => {
    navigation.tick(now)
    highlighted.forEach((object, index) => wrap(outlines[index], object))
    draw()
    frameListeners.forEach(listener => listener())
  })

  function bounds() {
    return model ? modelBounds(model) : ROOM.clone()
  }

  function floor() {
    return model && level ? floorOf(model, level) ?? 0 : 0
  }

  function show(next: THREE.Object3D, layout: Layout) {
    const first = !model

    if (model) {
      scene.remove(model)
      walls?.dispose()
      release(model)
    }

    next.traverse(node => {
      if (!(node as THREE.Mesh).isMesh) return
      const shadow = node.userData.shadow !== false && !inBackdrop(node)
      node.castShadow = shadow
      node.receiveShadow = shadow
    })

    model = next
    scene.add(next)
    const unplaced = arrange.arrange(next, layout)

    levels = findLevels(next)
    level = !first && (level === null || levels.includes(level)) ? level : 0
    decisions = findDecisions(next)

    const backdrops: THREE.Object3D[] = []
    next.traverse(node => { if (node.userData.backdrop === true) backdrops.push(node) })
    stage.setBackdrop(backdrops)

    const whole = modelBounds(next, false)
    walls = createWalls(next)
    aside = createAside(next, whole)
    reveal()
    fit(whole)
    if (first) navigation.reset(modelBounds(next), floor(), false)

    return { levels, levelNames: levelNames(next), level, decisions, hasWalls: walls.count > 0, unplaced }
  }

  function setLevel(next: number | null) {
    level = next
    if (!model) return

    reveal()
    if (level !== null) navigation.toFloor(floor())
  }

  function pick(clientX: number, clientY: number) {
    if (!model) return null

    const raycaster = new THREE.Raycaster()
    raycaster.setFromCamera(pointerOf(canvas, clientX, clientY), navigation.camera())

    const hit = raycaster
      .intersectObject(model, true)
      .find(candidate => isShown(candidate.object) && !isClippedAway(candidate) && !inBackdrop(candidate.object))

    if (!hit) return null

    let named = arrange.pieceOf(hit.object)
    for (let current: THREE.Object3D | null = hit.object; current && !named; current = current === model ? null : current.parent) {
      if (current.name) named = current
    }

    return { object: named, point: metres(hit.point) }
  }

  function describe(object: THREE.Object3D): Described {
    const box = boundsOf(object)
    const own = ownBox(object)
    const scale = object.getWorldScale(new THREE.Vector3())
    const size = own.isEmpty() ? box.getSize(new THREE.Vector3()) : own.getSize(new THREE.Vector3()).multiply(scale)
    const found = levelOf(object)

    return {
      name: object.name,
      centre: metres(box.getCenter(new THREE.Vector3())),
      size: metres(size.set(Math.abs(size.x), Math.abs(size.y), Math.abs(size.z))),
      ...(found !== null && { level: found }),
      ...(object.userData.wall === true && { wall: true as const }),
    }
  }

  function inventory() {
    const named: Described[] = []
    model?.traverse(object => {
      if (object.name) named.push(describe(object))
    })
    return named
  }

  function highlight(objects: THREE.Object3D[]) {
    highlighted = objects
    objects.forEach((object, index) => wrap(outlineFor(index), object))
    showOutlines(true)
    arrange.select(objects)
  }

  function focus(object: THREE.Object3D) {
    navigation.focus(boundsOf(object))
  }

  function setRatio(ratio: number) {
    renderer.setPixelRatio(ratio)
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
  }

  function capture(camera: THREE.Camera, { width = Infinity, pixelRatio = 0, type = 'image/png' } = {}) {
    const ratio = renderer.getPixelRatio()
    if (pixelRatio) setRatio(pixelRatio)

    showOutlines(false)
    for (let frame = 0; frame < PHOTO_FRAMES; frame++) render(camera)

    const scale = Math.min(1, width / canvas.width)
    const print = document.createElement('canvas')
    print.width = Math.round(canvas.width * scale)
    print.height = Math.round(canvas.height * scale)
    print.getContext('2d')!.drawImage(canvas, 0, 0, print.width, print.height)

    if (pixelRatio) setRatio(ratio)
    showOutlines(true)
    invalidate()

    return toPicture(print, type, 0.86)
  }

  function photograph(kind: Photo, width = 1280, type = 'image/png') {
    const aspect = canvas.width / canvas.height
    const camera = kind === 'view' ? navigation.camera() : kind === 'top' ? planCamera(bounds(), aspect) : overviewCamera(bounds(), aspect)
    return capture(camera, { width, type })
  }

  function aimLook(look: Look) {
    if (!model) throw new Error('There is no model to look at yet.')

    const camera = new THREE.PerspectiveCamera(LOOK_LENS, canvas.width / canvas.height, 0.01, 2000)
    const subject = look.object ? model.getObjectByName(look.object) : null

    if (look.object && !subject) throw new Error(`There is no object named “${look.object}”.`)
    if (subject && !isShown(subject)) throw new Error(`“${look.object}” isn’t showing: it is on another floor, or in an option that isn’t picked.`)

    if (Array.isArray(look.from)) {
      const at = look.at ?? (subject && metres(boundsOf(subject).getCenter(new THREE.Vector3())))
      if (!at) throw new Error('Give an object to look at, or both at and from as [x, y, z].')

      camera.position.set(...look.from)
      camera.lookAt(...at)
      return { camera, subject }
    }

    if (!subject) throw new Error('Give an object to look at, or both at and from as [x, y, z].')

    const side = look.from ?? 'front'
    if (!(side in sides)) throw new Error(`from is one of ${Object.keys(sides).join(', ')}, or a point [x, y, z].`)

    const sphere = boundsOf(subject).getBoundingSphere(new THREE.Sphere())
    const direction = new THREE.Vector3(...sides[side]).normalize().applyQuaternion(subject.getWorldQuaternion(new THREE.Quaternion()))
    const narrowest = Math.min(LOOK_LENS, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(LOOK_LENS) / 2) * camera.aspect)))
    const distance = sphere.radius / Math.sin(THREE.MathUtils.degToRad(narrowest) / 2) * 1.05

    camera.position.copy(sphere.center).addScaledVector(direction, distance)
    camera.lookAt(sphere.center)
    return { camera, subject }
  }

  function hideAllBut(subject: THREE.Object3D) {
    const hidden: THREE.Object3D[] = []

    model?.traverse(node => {
      if (!((node as THREE.Mesh).isMesh || (node as THREE.Light).isLight) || !node.visible) return
      for (let current: THREE.Object3D | null = node; current; current = current.parent) if (current === subject) return
      node.visible = false
      hidden.push(node)
    })

    return () => hidden.forEach(node => { node.visible = true })
  }

  async function look(request: Look) {
    const { camera, subject } = aimLook(request)
    camera.updateMatrixWorld()

    const mode = wallMode
    const show = request.alone && subject ? hideAllBut(subject) : () => {}
    wallMode = 'cutaway'

    try {
      return request.traced ? await traced(camera, LOOK_SAMPLES, { maxSize: LOOK_MAX }) : await capture(camera, { width: 1280 })
    } finally {
      show()
      wallMode = mode
      clearView(navigation.camera())
      invalidate()
    }
  }

  function fitTraceSize(maxWidth: number, maxHeight: number) {
    const scale = Math.min(1, maxWidth / canvas.width, maxHeight / canvas.height)
    return {
      width: Math.max(1, Math.round(canvas.width * scale)),
      height: Math.max(1, Math.round(canvas.height * scale)),
    }
  }

  async function traced(camera: THREE.Camera, samples: number, { maxSize, type }: TraceOptions, { canvas: print = document.createElement('canvas'), ...watch }: Watch = {}) {
    clearView(camera)
    showOutlines(false)
    const { width, height } = fitTraceSize(maxSize.width, maxSize.height)
    const restoreWalls = walls?.forTracing() ?? (() => {})
    const { look, restore } = stage.forTracing(camera, width, height)
    Object.assign(print, { width, height })
    const paper = print.getContext('2d')!
    tracing = true

    try {
      const { trace } = await import('./trace')
      const onPreview = (negative: Negative) => paper.putImageData(develop(negative, look), 0, 0)
      onPreview(await trace(scene, camera, { width, height, samples, onPreview, ...watch }))
      return await toPicture(print, type, 0.92)
    } finally {
      restore()
      restoreWalls()
      showOutlines(true)
      tracing = false
      invalidate()
    }
  }

  function screenshot(watch: Watch) {
    return traced(navigation.camera(), SCREENSHOT_SAMPLES, { maxSize: SCREENSHOT_MAX, type: 'image/jpeg' }, watch)
  }

  const projected = new THREE.Vector3()

  function toScreen([x, y, z]: THREE.Vector3Tuple) {
    projected.set(x, y, z).project(navigation.camera())
    return {
      x: (projected.x + 1) / 2 * canvas.clientWidth,
      y: (1 - projected.y) / 2 * canvas.clientHeight,
      hidden: projected.z > 1 || projected.z < -1,
    }
  }

  function dispose() {
    renderer.setAnimationLoop(null)
    observer.disconnect()
    navigation.dispose()
    arrange.dispose()
    stage.dispose()
    walls?.dispose()
    if (model) release(model)
    film.dispose()
    renderer.dispose()
  }

  return {
    show,
    setLevel,
    setChoices(next: Choices) {
      choices = next
      reveal()
    },
    setWalls(mode: WallMode) {
      wallMode = mode
      clearView(navigation.camera())
      invalidate()
    },
    setPlan(on: boolean) {
      navigation.setPlan(on, bounds())
      arrange.refresh()
    },
    arrange(layout: Layout) {
      return model ? arrange.arrange(model, layout) : []
    },
    piecesLeftOut(decision: string, kept: string) {
      const names: string[] = []
      model?.traverse(option => {
        if (option.userData.decision !== decision || option.userData.option === kept) return
        option.traverse(piece => { if (arrange.isPiece(piece)) names.push(piece.name) })
      })
      return names
    },
    isPiece: arrange.isPiece,
    guides: arrange.guides,
    grabs: arrange.grabs,
    setEditable: arrange.setEditable,
    onArranged(listener: (placements: Record<string, Placement>) => void) {
      arrangedListeners.add(listener)
      return () => { arrangedListeners.delete(listener) }
    },
    setDaylight: stage.setDaylight,
    frame: () => navigation.frame(bounds()),
    resetCamera: () => navigation.reset(bounds(), floor()),
    pick,
    focus,
    describe,
    inventory,
    highlight,
    photograph,
    look,
    screenshot,
    toScreen,
    findByName: (name: string) => model?.getObjectByName(name) ?? null,
    onCameraChange: navigation.onChange,
    onFrame(listener: () => void) {
      frameListeners.add(listener)
      return () => { frameListeners.delete(listener) }
    },
    dispose,
  }
}

export type Viewer = ReturnType<typeof createViewer>
