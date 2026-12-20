import * as THREE from 'three'
import { findLevels, levelNames, levelOf, showLevel } from './levels'
import { createNavigation, overviewCamera, planCamera } from './navigation'
import { createStage } from './stage'
import { createWalls, isClippedAway, type WallMode } from './walls'

export type { WallMode }

export type Photo = 'view' | 'overview' | 'top'

export type Described = {
  name: string
  centre: number[]
  size: number[]
  level?: number
  wall?: true
}

const DOWN = new THREE.Vector3(0, -1, 0)

const metres = (vector: THREE.Vector3) => vector.toArray().map(value => Math.round(value * 1000) / 1000)

function boundsOf(object: THREE.Object3D) {
  const box = new THREE.Box3().setFromObject(object)
  if (box.isEmpty()) box.set(new THREE.Vector3(-2, 0, -2), new THREE.Vector3(2, 2.5, 2))
  return box
}

function visibleBounds(root: THREE.Object3D) {
  const box = new THREE.Box3()
  root.traverseVisible(node => {
    if ((node as THREE.Mesh).isMesh) box.expandByObject(node)
  })

  if (box.isEmpty()) box.set(new THREE.Vector3(-2, 0, -2), new THREE.Vector3(2, 2.5, 2))
  return box
}

function ownBox(object: THREE.Object3D) {
  object.updateWorldMatrix(true, true)
  const inverse = object.matrixWorld.clone().invert()
  const relative = new THREE.Matrix4()
  const part = new THREE.Box3()
  const box = new THREE.Box3()

  object.traverse(node => {
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh || !mesh.geometry) return

    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
    relative.multiplyMatrices(inverse, mesh.matrixWorld)
    box.union(part.copy(mesh.geometry.boundingBox!).applyMatrix4(relative))
  })

  return box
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

function isShown(object: THREE.Object3D) {
  for (let current: THREE.Object3D | null = object; current; current = current.parent) {
    if (!current.visible) return false
  }

  return true
}

export function createViewer(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true })
  const { scene, fit } = createStage(renderer)
  const navigation = createNavigation(canvas, heightsBelow)

  const outline = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
    new THREE.LineBasicMaterial({ color: '#2f6df6', depthTest: false, transparent: true }),
  )
  outline.matrixAutoUpdate = false
  outline.renderOrder = 10
  outline.visible = false
  scene.add(outline)

  function wrap(object: THREE.Object3D) {
    const box = ownBox(object)
    if (box.isEmpty()) return

    const size = box.getSize(new THREE.Vector3()).max(new THREE.Vector3(0.01, 0.01, 0.01))
    const centre = box.getCenter(new THREE.Vector3())
    outline.matrix.copy(object.matrixWorld).multiply(new THREE.Matrix4().compose(centre, new THREE.Quaternion(), size))
  }

  let model: THREE.Object3D | null = null
  let walls: ReturnType<typeof createWalls> | null = null
  let levels: number[] = []
  let level: number | null = null
  let wallMode: WallMode = 'cutaway'
  let highlighted: THREE.Object3D | null = null
  const frameListeners = new Set<() => void>()

  function render(camera: THREE.Camera) {
    const standing = camera === navigation.camera() && navigation.isWalking()
    walls?.update(camera, standing ? 'up' : wallMode, level, levels[0] ?? null)
    renderer.render(scene, camera)
  }

  function resize() {
    const width = canvas.clientWidth || 1
    const height = canvas.clientHeight || 1
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(width, height, false)
    navigation.resize(width / height)
  }

  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()

  renderer.setAnimationLoop(now => {
    navigation.tick(now)
    if (highlighted) wrap(highlighted)
    render(navigation.camera())
    frameListeners.forEach(listener => listener())
  })

  function bounds() {
    return model ? visibleBounds(model) : boundsOf(new THREE.Object3D())
  }

  function show(next: THREE.Object3D) {
    const first = !model

    if (model) {
      scene.remove(model)
      walls?.dispose()
      release(model)
    }

    next.traverse(node => {
      if (!(node as THREE.Mesh).isMesh) return
      const shadow = node.userData.shadow !== false
      node.castShadow = shadow
      node.receiveShadow = shadow
    })

    model = next
    scene.add(next)

    levels = findLevels(next)
    level = levels.includes(level ?? NaN) ? level : levels.at(-1) ?? null
    showLevel(next, level)

    walls = createWalls(next)
    fit(boundsOf(next))
    if (first) navigation.frame(visibleBounds(next), false)

    return { levels, levelNames: levelNames(next), level, hasWalls: walls.count > 0 }
  }

  function setLevel(next: number | null) {
    level = next
    if (model) showLevel(model, level)
  }

  function pick(clientX: number, clientY: number) {
    if (!model) return null

    const rect = canvas.getBoundingClientRect()
    const pointer = new THREE.Vector2((clientX - rect.left) / rect.width * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1)
    const raycaster = new THREE.Raycaster()
    raycaster.setFromCamera(pointer, navigation.camera())

    const hit = raycaster
      .intersectObject(model, true)
      .find(candidate => isShown(candidate.object) && !isClippedAway(candidate))

    if (!hit) return null

    let named: THREE.Object3D | null = null
    for (let current: THREE.Object3D | null = hit.object; current && !named; current = current === model ? null : current.parent) {
      if (current.name) named = current
    }

    return { object: named, point: hit.point }
  }

  function heightsBelow(point: THREE.Vector3) {
    if (!model) return []

    return new THREE.Raycaster(point, DOWN)
      .intersectObject(model, true)
      .filter(hit => isShown(hit.object) && !isClippedAway(hit))
      .map(hit => hit.point.y)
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

  function highlight(object: THREE.Object3D | null) {
    highlighted = object
    outline.visible = Boolean(object)
  }

  function focus(object: THREE.Object3D) {
    if (navigation.isPlan()) return
    const box = boundsOf(object)
    const size = box.getSize(new THREE.Vector3()).length()
    const target = box.getCenter(new THREE.Vector3())
    const current = navigation.camera().position.clone().sub(target).normalize()
    navigation.fly({ target, position: target.clone().addScaledVector(current, Math.max(size * 1.6, 1.2)) })
  }

  function photograph(kind: Photo, width = 1280, type = 'image/png') {
    const aspect = canvas.width / canvas.height
    const camera = kind === 'view' ? navigation.camera() : kind === 'top' ? planCamera(bounds(), aspect) : overviewCamera(bounds(), aspect)

    outline.visible = false
    render(camera)

    const scale = Math.min(1, width / canvas.width)
    const film = document.createElement('canvas')
    film.width = Math.round(canvas.width * scale)
    film.height = Math.round(canvas.height * scale)
    film.getContext('2d')!.drawImage(canvas, 0, 0, film.width, film.height)

    outline.visible = Boolean(highlighted)
    render(navigation.camera())

    return new Promise<Blob>((resolve, reject) => film.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not take a picture.')), type, 0.86))
  }

  function screenshot() {
    const ratio = renderer.getPixelRatio()
    renderer.setPixelRatio(Math.min(window.devicePixelRatio * 2, 4))
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)

    outline.visible = false
    render(navigation.camera())

    const film = document.createElement('canvas')
    film.width = canvas.width
    film.height = canvas.height
    film.getContext('2d')!.drawImage(canvas, 0, 0)

    renderer.setPixelRatio(ratio)
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
    outline.visible = Boolean(highlighted)
    render(navigation.camera())

    return new Promise<Blob>((resolve, reject) => film.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not take a picture.')), 'image/png'))
  }

  const projected = new THREE.Vector3()

  function toScreen([x, y, z]: number[]) {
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
    walls?.dispose()
    if (model) release(model)
    renderer.dispose()
  }

  return {
    show,
    setLevel,
    setWalls: (mode: WallMode) => { wallMode = mode },
    setPlan: (on: boolean) => navigation.setPlan(on, bounds()),
    frame: () => navigation.frame(bounds()),
    resetCamera: () => navigation.reset(bounds()),
    pick,
    focus,
    describe,
    inventory,
    highlight,
    photograph,
    screenshot,
    toScreen,
    findByName: (name: string) => model?.getObjectByName(name) ?? null,
    onCameraChange: navigation.onChange,
    onWalkChange: navigation.onWalkChange,
    onFrame(listener: () => void) {
      frameListeners.add(listener)
      return () => { frameListeners.delete(listener) }
    },
    dispose,
  }
}

export type Viewer = ReturnType<typeof createViewer>
