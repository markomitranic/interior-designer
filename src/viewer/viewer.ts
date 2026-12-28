import * as THREE from 'three'
import { pointerOf } from '../dom'
import { discard, fieldsOf, isAdjustable, propsOf, type Props } from '../kit/adjustable'
import type { Type } from '../kit/flags'
import { placement, type Layout, type Placement } from '../studio/layout'
import { remember } from '../runtime/keep'
import type { Spot } from '../studio/todos'
import { aim, type Aim } from './aim'
import { createArrange } from './arrange'
import { createAside } from './aside'
import { followTime, isShown, onThePlot, ownBox, shade, sizeOf } from './bounds'
import { findContacts, type Contact } from './contacts'
import { chosenIn, findDecisions, isOption, optionShows, type Choices, type Decision } from './decisions'
import { createFilm } from './film'
import { CLASH } from './glow'
import type { FloorPlane } from './grid'
import { lightLamps } from './lamps'
import { findStoreys, followsLevel, isRoof, levelNames, levelOf, levelShows, type Storey } from './levels'
import { createCarry, createLanding } from './landing'
import { bentMirrors, createMirrors } from './mirrors'
import { createNavigation, EYES, FARTHEST, FIELD_OF_VIEW, TALL, overviewCamera, planCamera } from './navigation'
import { SELECTED } from './outline'
import { createPaint, type Finish } from './paint'
import type { Shelf } from '../kit/finishes'
import { createPace, FULL, type Level, type Quality } from './pace'
import { createPieces, copyPiece, type Arranged, type Item } from './pieces'
import { createPortraits } from './portraits'
import { print } from './print'
import './raycast'
import { lineOf, measureTo, visiblePart, type Anchor, type End, type Keys, type Measured, type Reading, type Tape } from './ruler'
import { snapTo } from './snap'
import { createStage, type Daylight } from './stage'
import { daylightOf, placeOf, type Season, type Weather } from './sun'
import { findStrays, isOutside } from './strays'
import { develop, type Negative } from './develop'
import type { Trace } from './trace'
import { inBackdrop, isFixture, ownType, typeOf } from './types'
import { createWalls, isCutAway, type WallMode } from './walls'

export { FARTHEST, FIELD_OF_VIEW, TALL }

export type { Arranged, Choices, Daylight, Decision, Finish, Item, Level, WallMode }

export type Photo = 'view' | 'overview' | 'top'

export type Look = Aim & {
  alone?: boolean
  props?: Props
  light?: 'dawn' | 'day' | 'dusk' | 'evening' | `${number}:${number}`
  season?: Season
  weather?: Weather
}

export type Described = {
  name: string
  centre: THREE.Vector3Tuple
  size: THREE.Vector3Tuple
  level?: number
  type: Type | 'furniture' | 'structure'
  props?: Props
}

export type Body = { feet: THREE.Vector3Tuple, tall: number, facing: number }

export type Viewpoint = { in: '3D' | 'floor plan', from: THREE.Vector3Tuple, at: THREE.Vector3Tuple, lookingAt: string | null }

const SETTLE_FRAMES = 32
const PORTRAITS_WAIT_MS = 250
const REST_MS = 200

const NEARBY = 4
const AHEAD = 3
const HEADROOM = 2.5
const PAST_THE_PLOT = 1.5
const PAPER_GRID = 25
const SCREENSHOT_SAMPLES = 160
const SCREENSHOT_MAX = { width: 1920, height: 1080 }
const PICTURE_WIDTH = 1280
const METER_WIDTH = 480
const MARGIN = 16

type Watch = Pick<Trace, 'onProgress' | 'signal'> & { canvas?: HTMLCanvasElement }
type TraceOptions = { maxSize: { width: number, height: number }, type?: string }

const round = (value: number) => Math.round(value * 1000) / 1000

const toPicture = (print: HTMLCanvasElement, type: string | undefined, quality: number) =>
  new Promise<Blob>((resolve, reject) => print.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not take a picture.')), type, quality))

function withMargin(camera: THREE.PerspectiveCamera | THREE.OrthographicCamera, width: number, height: number) {
  const wider = camera.clone()
  const size = { width: width + MARGIN * 2, height: height + MARGIN * 2 }
  wider.setViewOffset(width, height, -MARGIN, -MARGIN, size.width, size.height)
  return { camera: wider, ...size }
}

async function developed(picture: Blob) {
  const image = await createImageBitmap(picture)
  const pen = new OffscreenCanvas(image.width, image.height).getContext('2d')!
  pen.drawImage(image, 0, 0)
  return pen.getImageData(0, 0, image.width, image.height)
}

const metres = ({ x, y, z }: THREE.Vector3): THREE.Vector3Tuple => [round(x), round(y), round(z)]

const ROOM = new THREE.Box3(new THREE.Vector3(-2, 0, -2), new THREE.Vector3(2, 2.5, 2))

const AROUND_THE_HOUSE = new THREE.Vector3(0.9, 0, 0.9)

const OFF_THE_WALLS = new THREE.Vector3(-1, 0, -1)

const orRoom = (box: THREE.Box3) => box.isEmpty() ? ROOM.clone() : box

const boundsOf = (object: THREE.Object3D) => orRoom(new THREE.Box3().setFromObject(object))

function modelBounds(root: THREE.Object3D, visibleOnly = true, counts: (object: THREE.Object3D) => boolean = () => true) {
  const box = new THREE.Box3()
  const add = (node: THREE.Object3D) => {
    if ((node as THREE.Mesh).isMesh && !inBackdrop(node) && counts(node)) box.expandByObject(node)
  }

  if (visibleOnly) root.traverseVisible(add)
  else root.traverse(add)
  return orRoom(box)
}

function wallBounds(root: THREE.Object3D, visibleOnly = true) {
  const box = new THREE.Box3()
  const add = (node: THREE.Object3D) => {
    if ((node as THREE.Mesh).isMesh && typeOf(node) === 'wall') box.expandByObject(node)
  }

  if (visibleOnly) root.traverseVisible(add)
  else root.traverse(add)
  return box
}

function houseBounds(root: THREE.Object3D) {
  const box = wallBounds(root)
  return box.isEmpty() ? modelBounds(root) : box.expandByVector(AROUND_THE_HOUSE).intersect(modelBounds(root))
}

function standingRoom(root: THREE.Object3D) {
  const house = houseBounds(root)
  const room = wallBounds(root).expandByVector(OFF_THE_WALLS)
  return room.isEmpty() ? new THREE.Box3().setFromPoints([house.getCenter(new THREE.Vector3())]) : room
}

function ceilingOf(root: THREE.Object3D, highest: number) {
  return Math.max(wallBounds(root, false).max.y, highest + HEADROOM)
}

function isNamedIn({ objects }: Layout, object: THREE.Object3D) {
  for (let current: THREE.Object3D | null = object; current; current = current.parent) if (current.name in objects) return true
  return false
}

type Disposable = { dispose: () => void }

function resourcesOf(roots: THREE.Object3D[], loose: THREE.Material[]) {
  const materials = new Set(loose)
  const resources = new Set<Disposable>()

  for (const root of roots) root.traverse(node => {
    const { geometry, material } = node as THREE.Mesh
    if ('dispose' in node) resources.add(node as THREE.Object3D & Disposable)
    if (geometry) resources.add(geometry)
    for (const each of [material].flat()) if (each) materials.add(each)
  })

  for (const material of materials) {
    resources.add(material)
    for (const value of Object.values(material)) if ((value as THREE.Texture)?.isTexture) resources.add(value as THREE.Texture)
  }
  return resources
}

export function createViewer(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true })
  renderer.shadowMap.autoUpdate = false
  let stale = true
  let relit = false
  const invalidate = () => { stale = true }
  const relight = () => { relit = true }
  const recast = () => { renderer.shadowMap.needsUpdate = true }

  const stage = createStage(renderer, relight, matchMedia('(prefers-color-scheme: dark)'))
  const { scene, sun, fit } = stage
  const mirrors = createMirrors(renderer, scene)
  const pace = createPace()
  const films = new Map<string, ReturnType<typeof createFilm>>()
  const printed = new THREE.WebGLRenderTarget(1, 1)
  const printedMirrors = createMirrors(renderer, scene)
  const darkroom = createFilm({ renderer, scene, sun, mirrors: printedMirrors, edgeSamples: FULL.edgeSamples, print: printed })
  const arrangedListeners = new Set<(placements: Record<string, Placement>) => void>()
  const navigation = createNavigation(canvas, event => arrange.claims(event), changeFloor, { house, standable })
  const camera = () => navigation.camera()
  const pieces = createPieces()
  const paint = createPaint()
  const landing = createLanding({ canvas, camera, pieces, storeys: () => storeys })
  const carrying = createCarry({ canvas, pieces, landing, storey: () => storeyOn(level), plot: () => grounds(), invalidate })
  const arrange = createArrange({
    canvas,
    camera,
    pieces,
    landing,
    plot: () => grounds(),
    hit: (clientX, clientY) => hitAt(clientX, clientY)?.object ?? null,
    invalidate,
    onArranged: placements => arrangedListeners.forEach(listener => listener(placements)),
  })

  const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1))
  const edgeColour = new THREE.LineBasicMaterial({ color: SELECTED, depthTest: false, depthWrite: false, transparent: true })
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
    outlines.forEach((outline, index) => { outline.visible = shown && index < highlighted.length && isShown(highlighted[index]) })
  }

  let model: THREE.Object3D | null = null
  let walls: ReturnType<typeof createWalls> | null = null
  let aside: ReturnType<typeof createAside> | null = null
  let level = 0
  let storeys: Storey[] = [{ level: 0, line: 0, from: -Infinity, to: Infinity }]
  let plot = ROOM.clone()
  let whole = false
  let props: Layout['props'] = {}
  let decisions: Decision[] = []
  let choices: Choices = {}
  let wallMode: WallMode = 'cutaway'
  let highlighted: THREE.Object3D[] = []
  let contacts: Contact[] = []
  let tracing = false
  const portraits = createPortraits({ renderer, environment: scene.environment, original: pieces.original, find: uncut, busy: () => tracing || arrange.isHolding() || performance.now() - shown.movedAt < PORTRAITS_WAIT_MS })

  function uncut(name: string) {
    walls?.raise()
    invalidate()
    return pieces.original(name)
  }

  function rebuilt<Result>(change: () => Result) {
    walls?.raise()
    const result = change()
    retime()
    walls?.survey()
    reveal()
    invalidate()
    return result
  }

  function setProps(next: Layout['props']) {
    props = next
    return rebuilt(() => pieces.adjust(props))
  }

  let timed = stage.when()

  function retime(now = stage.when()) {
    for (const root of model ? [model, ...pieces.stowed()] : []) followTime(root, now)
    const turned = now.season !== timed.season || now.dark !== timed.dark || now.weather !== timed.weather
    timed = now
    if (turned) invalidate()
    else relight()
  }

  stage.onTime(retime)

  const frameListeners = new Set<() => void>()

  function clearView(camera: THREE.Camera) {
    const touring = camera === navigation.camera() && navigation.isWalking()
    const flat = camera instanceof THREE.OrthographicCamera
    showWhole(!flat && (touring || wallMode === 'roof'))
    walls?.update(camera, whole ? 'roof' : wallMode, level)
    aside?.update(camera)
    stage.clearHaze(camera === navigation.camera() ? navigation.pulledBack() : 0)
  }

  function showWhole(next: boolean) {
    if (whole === next) return
    whole = next
    sortVisible()
  }

  function sortVisible() {
    recast()
    const chosen = chosenIn(decisions, choices)
    model?.traverse(object => {
      if (followsLevel(object) || isOption(object)) object.visible = (whole || levelShows(object, level)) && optionShows(object, chosen)
    })
  }

  function reveal() {
    if (!model) return

    sortVisible()
    showOutlines(true)
    clearView(navigation.camera())
    arrange.refresh()
  }

  function filmFor({ pixelRatio, edgeSamples }: Quality) {
    const size = `${pixelRatio} × ${edgeSamples}`
    const film = films.get(size) ?? createFilm({ renderer, scene, sun, mirrors, edgeSamples })
    films.set(size, film)
    return film
  }

  const shown = { quality: FULL, camera: null as THREE.Camera | null, place: new THREE.Matrix4(), lens: new THREE.Matrix4(), settling: 0, movedAt: 0 }

  function moved(camera: THREE.Camera) {
    const still = shown.camera === camera && shown.place.equals(camera.matrixWorld) && shown.lens.equals(camera.projectionMatrix)
    shown.camera = camera
    shown.place.copy(camera.matrixWorld)
    shown.lens.copy(camera.projectionMatrix)
    return !still
  }

  const resourcesInUse = () => resourcesOf(model ? [model, ...pieces.stowed()] : [], paint.materials())

  let leftovers: Disposable[] = []

  function sweep() {
    leftovers.forEach(resource => resource.dispose())
    leftovers = []
  }

  function draw(now: number) {
    if (tracing) return
    const camera = navigation.camera()
    camera.updateMatrixWorld()

    const carried = carrying.carried()
    if (stale || relit) recast()
    if (stale) {
      films.forEach(film => film.restart())
      contacts = navigation.isWalking() ? [] : findContacts(pieces, carried ? [carried] : arrange.movable())
      edgeColour.color.set(contacts.length && !carried ? CLASH : SELECTED)
    }
    const moving = moved(camera) || (stale && (carried !== null || arrange.isHolding()))
    if (moving) shown.movedAt = now
    pace.count(now, moving)

    const quality = now - shown.movedAt < REST_MS ? pace.moving() : pace.atRest()
    if (moving || stale || quality !== shown.quality) shown.settling = SETTLE_FRAMES
    if (relit) shown.settling = Math.max(shown.settling, 1)
    shown.quality = quality
    stale = false
    relit = false
    if (shown.settling === 0) return

    if (quality === pace.atRest()) shown.settling--
    clearView(camera)
    stage.setSkySharpness(pace.quality().sky)
    lightLamps(scene)
    filmFor(quality).render(camera, quality, navigation.isWalking() ? null : floorPlane(), {
      objects: carried ? [carried] : highlighted,
      colour: contacts.length ? CLASH : SELECTED,
      clashes: contacts.flatMap(({ points }) => points),
    })
    sweep()
  }

  const storeyOn = (level: number) => storeys.find(storey => storey.level === level)!

  const greysBelow = () => !navigation.isWalking() && level > 0

  const grounds = () => stage.hasBackdrop() ? plot : plot.clone().expandByVector(new THREE.Vector3(PAPER_GRID, 0, PAPER_GRID))

  function isGreyed(point: THREE.Vector3) {
    return greysBelow() && (point.y < storeyOn(level).from || isOutside(grounds(), point))
  }

  function floorPlane(): FloorPlane {
    return { height: storeyOn(level).line, plot, fade: stage.hasBackdrop() ? PAST_THE_PLOT : PAPER_GRID, greysBelow: greysBelow(), onSurfaces: true }
  }

  function paperGrid(): FloorPlane | null {
    return stage.hasBackdrop() ? null : { height: 0, plot, fade: PAPER_GRID, greysBelow: false, onSurfaces: false }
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
    draw(now)
    frameListeners.forEach(listener => listener())
  })

  function bounds() {
    return model ? modelBounds(model) : ROOM.clone()
  }

  function house() {
    return model ? houseBounds(model) : ROOM.clone()
  }

  function room() {
    return model ? standingRoom(model) : ROOM.clone()
  }

  function standable() {
    return level > 0 ? room() : bounds()
  }

  const floor = () => storeyOn(level).line

  function show(next: THREE.Object3D, layout: Layout) {
    const first = !model
    walls?.raise()
    const before = resourcesInUse()
    paint.bareAgain()
    const cut = walls
    if (model) scene.remove(model)

    shade(next)
    pace.restart()
    model = next
    scene.add(next)
    const isBuilt = (object: THREE.Object3D) => !isNamedIn(layout, object)
    storeys = findStoreys(next, isBuilt)
    level = !first && storeys.some(storey => storey.level === level) ? level : 0
    decisions = findDecisions(next)
    const arranged = pieces.load(next, layout, storeys)
    stage.setPlace(placeOf(next.userData.place))
    props = layout.props
    paint.load(next, object => isBuilt(object) && !inBackdrop(object))
    const after = resourcesInUse()
    leftovers.push(...[...before].filter(resource => !after.has(resource)), ...cut ? [cut] : [])
    paint.apply(layout.paint)

    const backdrops: THREE.Object3D[] = []
    next.traverse(node => { if (ownType(node) === 'backdrop') backdrops.push(node) })
    stage.setBackdrop(backdrops)

    const everything = modelBounds(next, false)
    plot = modelBounds(next, false, isBuilt)
    walls = createWalls(next, storeys[0].level, pieces.isWall, recast)
    aside = createAside(next, everything, recast)
    reveal()
    fit(everything)
    navigation.setFloors(storeys.map(({ line }) => line), ceilingOf(next, storeys.at(-1)!.line))
    if (first) navigation.reset(floor(), false)

    return { levels: storeys.map(({ level }) => level), levelNames: levelNames(next), level, decisions, arranged, finishes: paint.finishes(), bentMirrors: bentMirrors(next), place: next.userData.place ?? null }
  }

  function hold() {
    walls?.raise()
    const putBack = remember(model ? [model, ...pieces.stowed()] : [])
    paint.bareAgain()
    pieces.clearCopies()
    return () => {
      putBack()
      if (model) scene.add(model)
      paint.wear()
      reveal()
      invalidate()
    }
  }

  function changeFloor(line: number) {
    level = storeys.find(storey => storey.line === line)!.level
    reveal()
  }

  function setLevel(next: number) {
    level = next
    if (!model) return

    reveal()
    navigation.toFloor(floor())
  }

  function hitAt(clientX: number, clientY: number, objects = model ? onThePlot(model) : []) {
    const raycaster = new THREE.Raycaster()
    raycaster.setFromCamera(pointerOf(canvas, clientX, clientY), navigation.camera())

    const hit = raycaster
      .intersectObjects(objects, false)
      .find(({ object, point }) => !isCutAway(object, point))
    return hit && !isGreyed(hit.point) ? hit : null
  }

  function pick(clientX: number, clientY: number) {
    const hit = hitAt(clientX, clientY)
    if (!hit) return null

    let object = pieces.pieceOf(hit.object)
    let part = object
    for (let current: THREE.Object3D | null = hit.object; current && !object; current = current === model ? null : current.parent) {
      if (isFixture(current)) object = current
      if (current.name) part ??= current
    }

    return { object, part: object ?? part, point: metres(hit.point) }
  }

  function endAt(at: THREE.Vector3Tuple, object: THREE.Object3D): End {
    const piece = pieces.pieceOf(object)
    const name = piece && pieces.nameOf(piece)
    const offset = name && offsetIn(name, at)
    return { at, ...(offset && { on: { object: name, offset } }) }
  }

  function viewpoint(): Viewpoint {
    const { left, top, width, height } = canvas.getBoundingClientRect()
    const middle = pick(left + width / 2, top + height / 2)
    const camera = navigation.camera()
    const ahead = camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(AHEAD).add(camera.position)

    return {
      in: navigation.isFlat() ? 'floor plan' : '3D',
      from: metres(camera.position),
      at: middle?.point ?? metres(ahead),
      lookingAt: middle?.part?.name ?? null,
    }
  }

  function standing() {
    return metres(standable().clampPoint(navigation.place(), new THREE.Vector3()).setY(floor()))
  }

  function measure(clientX: number, clientY: number, from: End | null, { shiftKey, ctrlKey }: Keys): Reading | null {
    if (!model) return null

    const objects = onThePlot(model)
    const cast = (x: number, y: number) => hitAt(x, y, objects)
    const near = ctrlKey ? null : snapTo(clientX, clientY, { canvas, camera: navigation.camera(), pieces, cast })
    const caught = near && !isGreyed(near.point) ? near : null
    const hit = caught ?? cast(clientX, clientY)
    if (!hit) return null

    const { to, axis } = from ? measureTo(new THREE.Vector3(...from.at), hit.point, navigation.isFlat(), shiftKey) : { to: hit.point }
    return { end: endAt(metres(to), hit.object), axis, caught: caught && { kind: caught.kind, at: metres(caught.point) } }
  }

  function heldAt(at: THREE.Vector3Tuple, on: Anchor | undefined, floor: number) {
    if (!on) return floor === level ? at : null

    const piece = pieces.standing(on.object)
    if (!piece || !isShown(piece) || (levelOf(piece) ?? 0) !== level) return null
    return metres(piece.localToWorld(new THREE.Vector3(...on.offset)))
  }

  function tapeLine(tape: Tape) {
    const from = heldAt(tape.from, tape.fromOn, tape.level)
    const to = heldAt(tape.to, tape.toOn, tape.level)
    return from && to && lineOf(tape, { from, to })
  }

  function describe(object: THREE.Object3D): Described {
    const box = boundsOf(object)
    const found = levelOf(object)
    const props = propsOf(object)

    return {
      name: object.name,
      type: pieces.pieceOf(object) ? 'furniture' : typeOf(object) ?? 'structure',
      centre: metres(box.getCenter(new THREE.Vector3())),
      size: sizeOf(object),
      ...(found !== null && { level: found }),
      ...(props && { props }),
    }
  }

  function inventory() {
    const named: Described[] = []
    model?.traverse(object => {
      if (object.name) named.push(describe(object))
    })
    return named
  }

  function strays() {
    if (!model) return []
    const chosen = chosenIn(decisions, choices)
    return findStrays(model, { storeys, plot: grounds(), isPiece: pieces.isStanding, isPicked: object => optionShows(object, chosen) })
  }

  function stored() {
    return pieces.stowed().map(object => {
      const { name, size } = describe(object)
      return { name, size }
    })
  }

  function rearrange(layout: Layout): Arranged {
    if (!model) return { unplaced: [], guessed: {}, misfits: {} }

    props = layout.props
    return rebuilt(() => {
      paint.apply(layout.paint)
      return pieces.arrange(layout)
    })
  }

  function brushAt(clientX: number, clientY: number, on: Shelf, wholeRoom: boolean) {
    const hit = hitAt(clientX, clientY)
    if (!hit || !model) return []

    const surface = paint.surfaceAt(hit, landing.rayAt(clientX, clientY).ray.direction, on)
    return !surface ? [] : wholeRoom ? paint.inRoomOf(surface) : [surface.name]
  }

  function tryPaint(names: string[], finish: string | null) {
    const trial = names.length ? { names, finish } : null
    if (paint.isNew(trial)) rebuilt(() => paint.tryOn(trial))
  }

  function carry(name: string, onEnd: (placement: Placement | null) => void) {
    const original = uncut(name)
    if (!original || !model) return

    const taken = pieces.isStanding(original) ? copyPiece(original) : original
    carrying.carry(taken, model, spot => {
      if (taken !== original) discard(taken)
      onEnd(spot && placement(spot.at, spot.turn))
    })
  }

  function highlight(objects: THREE.Object3D[]) {
    highlighted = objects
    objects.forEach((object, index) => wrap(outlineFor(index), object))
    showOutlines(true)
    arrange.select(objects)
  }

  function goTo(at: THREE.Vector3Tuple, object: THREE.Object3D | null) {
    const near = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(...at), new THREE.Vector3(NEARBY, NEARBY, NEARBY))
    const part = object ? boundsOf(object).intersect(near) : near
    navigation.focus(part.isEmpty() ? near : part)
  }

  function offsetIn(name: string, at: THREE.Vector3Tuple) {
    const piece = pieces.standing(name)
    return piece && metres(piece.worldToLocal(new THREE.Vector3(...at)))
  }

  function pointOf({ at, object, offset }: Spot): THREE.Vector3Tuple {
    const piece = object && offset ? pieces.standing(object) : null
    return piece ? metres(piece.localToWorld(new THREE.Vector3(...offset!))) : at
  }

  async function capture(camera: THREE.Camera, width = PICTURE_WIDTH, type = 'image/png', quality = pace.quality()) {
    const scale = Math.min(1, width / canvas.width)
    printed.setSize(Math.round(canvas.width * scale), Math.round(canvas.height * scale))

    showOutlines(false)
    clearView(camera)
    lightLamps(scene)
    recast()
    darkroom.render(camera, quality, paperGrid())

    recast()
    showOutlines(true)
    clearView(navigation.camera())

    return print(renderer, printed, { type, quality: 0.86 })
  }

  function photograph(kind: Photo, width?: number, type?: string) {
    const aspect = canvas.width / canvas.height
    const camera = kind === 'view' ? navigation.camera() : kind === 'top' ? planCamera(bounds(), aspect) : overviewCamera(bounds(), aspect)
    return capture(camera, width, type)
  }

  const snapshot = (width = Infinity) => capture(navigation.camera(), width, 'image/jpeg', FULL)

  function aimLook(look: Look) {
    if (!model) throw new Error('There is no model to look at yet.')

    const subject = look.object ? model.getObjectByName(look.object) ?? pieces.stowed().find(({ name }) => name === look.object) ?? null : null

    if (look.object && !subject) throw new Error(`There is no object named “${look.object}”.`)
    if (subject && !isShown(subject)) throw new Error(`“${look.object}” isn’t showing: it is on another floor, or in an option that isn’t picked.`)

    return { camera: aim(look, subject, subject && boundsOf(subject), canvas.width / canvas.height), subject }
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

  function tryOn(name: string | undefined, tried: Props) {
    if (!name) throw new Error('Give the object that these props are for.')
    const misfits = rebuilt(() => pieces.adjust({ ...props, [name]: { ...props[name], ...tried } }))[name]
    if (misfits.length) throw new Error(misfits.join(' '))
  }

  async function look(request: Look) {
    const daylight = stage.daylight()
    const season = stage.season()
    const weather = stage.weather()
    const mode = wallMode
    const named = request.object ? model?.getObjectByName(request.object) : null
    wallMode = mode === 'roof' || (named && isRoof(named)) ? 'roof' : 'cutaway'
    showWhole(wallMode === 'roof')

    try {
      stage.setSeason(request.season ?? 'summer')
      stage.setWeather(request.weather ?? 'sunny')
      stage.setDaylight(daylightOf(request.light) ?? 'day')
      if (request.props) tryOn(request.object, request.props)
      return shoot(request)
    } finally {
      stage.setSeason(season)
      stage.setWeather(weather)
      stage.setDaylight(daylight)
      if (request.props) setProps(props)
      wallMode = mode
      clearView(navigation.camera())
      invalidate()
    }
  }

  function shoot(request: Look) {
    const { camera, subject } = aimLook(request)

    const stowed = subject && !subject.parent ? subject : null
    if (stowed) model?.add(stowed)
    const show = (request.alone || stowed) && subject ? hideAllBut(subject) : () => {}

    try {
      return capture(camera)
    } finally {
      show()
      stowed?.removeFromParent()
    }
  }

  function fitTraceSize(maxWidth: number, maxHeight: number) {
    const scale = Math.min(1, maxWidth / canvas.width, maxHeight / canvas.height)
    return {
      width: Math.max(1, Math.round(canvas.width * scale)),
      height: Math.max(1, Math.round(canvas.height * scale)),
    }
  }

  async function traced(camera: THREE.PerspectiveCamera | THREE.OrthographicCamera, samples: number, { maxSize, type }: TraceOptions, { canvas: print = document.createElement('canvas'), ...watch }: Watch = {}) {
    const normal = await developed(await capture(camera, METER_WIDTH, 'image/png', FULL))
    clearView(camera)
    showOutlines(false)
    const { width, height } = fitTraceSize(maxSize.width, maxSize.height)
    const restoreWalls = walls?.forTracing() ?? (() => {})
    const framed = withMargin(camera, width, height)
    const { look, restore } = stage.forTracing(framed.camera, framed.width, framed.height)
    Object.assign(print, { width, height })
    const paper = print.getContext('2d')!
    tracing = true

    try {
      const { trace } = await import('./trace')
      const onPreview = (negative: Negative) => paper.putImageData(develop(negative, normal, look), -MARGIN, -MARGIN)
      onPreview(await trace(scene, framed.camera, { width: framed.width, height: framed.height, samples, onPreview, ...watch }))
      return await toPicture(print, type, 0.92)
    } finally {
      restore()
      restoreWalls()
      showOutlines(true)
      tracing = false
      invalidate()
    }
  }

  let lastShot: Promise<unknown> = Promise.resolve()

  function screenshot(watch: Watch) {
    const shot = lastShot.then(() => takeShot(watch))
    lastShot = shot.catch(() => {})
    return shot
  }

  async function takeShot(watch: Watch) {
    watch.signal?.throwIfAborted()
    const mode = wallMode
    if (navigation.isInside()) wallMode = 'roof'

    try {
      return await traced(navigation.camera(), SCREENSHOT_SAMPLES, { maxSize: SCREENSHOT_MAX, type: 'image/jpeg' }, watch)
    } finally {
      wallMode = mode
      clearView(navigation.camera())
      invalidate()
    }
  }

  function isUnderRoof(at: THREE.Vector3Tuple) {
    const up = new THREE.Raycaster(new THREE.Vector3(...at), new THREE.Vector3(0, 1, 0))
    return model !== null && up.intersectObject(model, true).some(hit => isRoof(hit.object))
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

  function lineOnScreen(line: Measured) {
    const part = visiblePart(line, navigation.camera())
    if (!part) return null

    const place = ({ x, y, w }: THREE.Vector4) => ({ x: (x / w + 1) / 2 * canvas.clientWidth, y: (1 - y / w) / 2 * canvas.clientHeight })
    return { from: place(part.from), to: place(part.to), startShows: part.enters === 0, endShows: part.leaves === 1 }
  }

  function dispose() {
    renderer.setAnimationLoop(null)
    observer.disconnect()
    navigation.dispose()
    arrange.dispose()
    carrying.dispose()
    portraits.dispose()
    stage.dispose()
    walls?.dispose()
    sweep()
    for (const resource of resourcesInUse()) resource.dispose()
    films.forEach(film => film.dispose())
    darkroom.dispose()
    mirrors.dispose()
    printedMirrors.dispose()
    printed.dispose()
    renderer.dispose()
  }

  return {
    show,
    hold,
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
    setFlat: navigation.setFlat,
    isFlat: navigation.isFlat,
    wantFlat: navigation.wantFlat,
    setPanning: navigation.setPanning,
    refresh: arrange.refresh,
    arrange: rearrange,
    piecesLeftOut: (decision: string, kept: string) =>
      pieces.namesIn(({ userData }) => userData.decision === decision && userData.option !== kept),
    isPiece: pieces.isStanding,
    originalOf: pieces.originalOf,
    items: pieces.items,
    stored,
    strays,
    beside: arrange.beside,
    putBack: arrange.putBack,
    carry,
    portrait: portraits.portrait,
    lookOf: portraits.lookOf,
    isAdjustable(name: string) {
      const original = pieces.original(name)
      return original !== null && isAdjustable(original)
    },
    brushAt,
    tryPaint,
    painted: paint.painted,
    unpaintable: paint.misfits,
    surfaces: () => paint.surfaces().map(({ name, on, finish, box }) => ({
      name,
      on,
      centre: metres(box.getCenter(new THREE.Vector3())),
      size: metres(box.getSize(new THREE.Vector3())),
      ...(finish && { paint: finish }),
    })),
    guides: arrange.guides,
    contacts: () => contacts,
    grabs: arrange.grabs,
    takeHandle: arrange.takeHandle,
    isHolding: arrange.isHolding,
    onArranged(listener: (placements: Record<string, Placement>) => void) {
      arrangedListeners.add(listener)
      return () => { arrangedListeners.delete(listener) }
    },
    setDaylight: stage.setDaylight,
    setSeason: stage.setSeason,
    setWeather: stage.setWeather,
    when: stage.when,
    onTime: stage.onTime,
    qualityLevel: () => pace.quality().level,
    averageRate: pace.average,
    chooseQuality: pace.choose,
    setProps,
    fieldsOf,
    level: () => level,
    height: (from = level) => (navigation.height() - storeyOn(from).line) / EYES,
    setHeight: (height: number, from = level) => navigation.setHeight(storeyOn(from).line + height * EYES),
    setFieldOfView: navigation.setFieldOfView,
    frame: () => navigation.frame(bounds()),
    resetCamera: () => navigation.reset(floor()),
    distance: navigation.distance,
    setDistance: navigation.setDistance,
    body: (): Body => ({ feet: metres(navigation.place().setY(floor())), tall: (navigation.height() - floor()) / EYES, facing: navigation.facing() }),
    isInside: navigation.isInside,
    standUp: () => navigation.stepDown(room()),
    walk: navigation.walk,
    stopWalking: navigation.stopWalking,
    pauseWalking: navigation.pauseWalking,
    resumeWalking: navigation.resumeWalking,
    isWalking: navigation.isWalking,
    pick,
    viewpoint,
    standing,
    measure,
    tapeLine,
    goTo,
    isRoof,
    isUnderRoof,
    levelOf,
    offsetIn,
    pointOf,
    describe,
    inventory,
    highlight,
    photograph,
    snapshot,
    look,
    screenshot,
    toScreen,
    lineOnScreen,
    findByName: (name: string) => model?.getObjectByName(name) ?? null,
    isShowing(name: string) {
      const object = model?.getObjectByName(name)
      return object !== undefined && isShown(object)
    },
    onCameraChange: navigation.onChange,
    onZoom: navigation.onZoom,
    planHeading: navigation.heading,
    onFrame(listener: () => void) {
      frameListeners.add(listener)
      return () => { frameListeners.delete(listener) }
    },
    dispose,
  }
}

export type Viewer = ReturnType<typeof createViewer>
