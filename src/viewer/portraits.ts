import * as THREE from 'three'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { copyPiece } from './pieces'

const SIZE = 480
const LENS = 26
const FROM = new THREE.Vector3(0.55, 0.42, 1).normalize()
const PAPER = '#dfe1df'

type Options = {
  renderer: THREE.WebGLRenderer
  environment: THREE.Texture | null
  find: (name: string) => THREE.Object3D | null
  busy: () => boolean
}

const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve))

function withoutLights(object: THREE.Object3D) {
  const lights: THREE.Object3D[] = []
  object.traverse(node => { if ((node as THREE.Light).isLight) lights.push(node) })
  lights.forEach(light => light.removeFromParent())
  return object
}

function boxOf(object: THREE.Object3D) {
  const box = new THREE.Box3()
  const add = (node: THREE.Object3D) => {
    if ((node as THREE.Mesh).isMesh) box.union(new THREE.Box3().setFromObject(node))
    else node.children.filter(child => child.userData.wall !== true).forEach(add)
  }

  object.updateMatrixWorld(true)
  add(object)
  return box
}

function frame(object: THREE.Object3D) {
  const sphere = boxOf(object).getBoundingSphere(new THREE.Sphere())
  const camera = new THREE.PerspectiveCamera(LENS, 1, 0.01, 200)
  camera.position.copy(sphere.center).addScaledVector(FROM, sphere.radius / Math.sin(THREE.MathUtils.degToRad(LENS) / 2) * 0.96)
  camera.lookAt(sphere.center)
  camera.updateMatrixWorld()
  return camera
}

export function createPortraits({ renderer, environment, find, busy }: Options) {
  const studio = new THREE.Scene()
  studio.environment = environment
  studio.environmentIntensity = 0.55
  studio.background = new THREE.Color(PAPER)

  const key = new THREE.DirectionalLight('#fff4e6', 2.6)
  key.position.set(-1.2, 2, 1.4)
  studio.add(key, new THREE.HemisphereLight('#ffffff', '#cfc9bf', 0.5))

  const exposed = new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.HalfFloatType, samples: 4 })
  const printed = new THREE.WebGLRenderTarget(SIZE, SIZE)
  const output = new OutputPass()
  output.renderToScreen = false

  const taken = new Map<string, Promise<string | null>>()
  let queue: Promise<unknown> = Promise.resolve()

  async function take(name: string) {
    while (busy()) await nextFrame()
    const original = find(name)
    if (!original) return null

    const sitter = withoutLights(copyPiece(original))
    delete sitter.userData.level
    sitter.position.set(0, 0, 0)
    sitter.rotation.set(0, 0, 0)
    studio.add(sitter)
    const camera = frame(sitter)

    try {
      renderer.setRenderTarget(exposed)
      const compiled = renderer.compileAsync(studio, camera)
      renderer.setRenderTarget(null)
      await compiled
      while (busy()) await nextFrame()

      renderer.setRenderTarget(exposed)
      renderer.render(studio, camera)
      output.render(renderer, printed, exposed, 0, false)
      renderer.setRenderTarget(null)
      return await print()
    } finally {
      studio.remove(sitter)
    }
  }

  async function print() {
    const pixels = new Uint8Array(SIZE * SIZE * 4)
    await renderer.readRenderTargetPixelsAsync(printed, 0, 0, SIZE, SIZE, pixels)

    const image = new ImageData(SIZE, SIZE)
    for (let row = 0; row < SIZE; row++) image.data.set(pixels.subarray((SIZE - 1 - row) * SIZE * 4, (SIZE - row) * SIZE * 4), row * SIZE * 4)

    const paper = new OffscreenCanvas(SIZE, SIZE)
    paper.getContext('2d')!.putImageData(image, 0, 0)
    return URL.createObjectURL(await paper.convertToBlob({ type: 'image/webp', quality: 0.9 }))
  }

  function portrait(name: string) {
    const known = taken.get(name)
    if (known) return known

    const picture = queue.then(() => take(name)).catch(error => {
      console.error(error)
      return null
    })
    queue = picture
    taken.set(name, picture)
    return picture
  }

  function forget() {
    for (const picture of taken.values()) picture.then(url => { if (url) URL.revokeObjectURL(url) })
    taken.clear()
  }

  function dispose() {
    forget()
    exposed.dispose()
    printed.dispose()
    output.dispose()
  }

  return { portrait, forget, dispose }
}
