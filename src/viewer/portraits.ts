import * as THREE from 'three'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { discard } from '../kit/adjustable'
import { boxAround } from './bounds'
import { heldBy } from './held'
import { copyPiece } from './pieces'
import { print } from './print'

const SIZE = 480
const LENS = 26
const FROM = new THREE.Vector3(0.55, 0.42, 1).normalize()
const PAPER = '#dce6d1'

type Options = {
  renderer: THREE.WebGLRenderer
  environment: THREE.Texture | null
  original: (name: string) => THREE.Object3D | null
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
  const box = boxAround([object])
  const { x, z } = box.getSize(new THREE.Vector3())
  if (heldBy(object) === 'ceiling') box.max.y = Math.min(box.max.y, box.min.y + Math.max(x, z))
  return box
}

function lookOf(object: THREE.Object3D | null) {
  const ids: string[] = []
  object?.traverse(node => { ids.push(node.uuid, ...[(node as THREE.Mesh).material ?? []].flat().map(({ uuid }) => uuid)) })
  return ids.join()
}

function frame(object: THREE.Object3D) {
  const sphere = boxOf(object).getBoundingSphere(new THREE.Sphere())
  const camera = new THREE.PerspectiveCamera(LENS, 1, 0.01, 200)
  camera.position.copy(sphere.center).addScaledVector(FROM, sphere.radius / Math.sin(THREE.MathUtils.degToRad(LENS) / 2) * 0.96)
  camera.lookAt(sphere.center)
  camera.updateMatrixWorld()
  return camera
}

export function createPortraits({ renderer, environment, original, find, busy }: Options) {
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

  const taken = new Map<string, { look: string, picture: Promise<string | null> }>()
  let queue: Promise<unknown> = Promise.resolve()

  async function take(name: string) {
    while (busy()) await nextFrame()
    const piece = find(name)
    if (!piece) return null

    const sitter = withoutLights(copyPiece(piece))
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
      return URL.createObjectURL(await print(renderer, printed, { type: 'image/webp', quality: 0.9 }))
    } finally {
      studio.remove(sitter)
      discard(sitter)
    }
  }

  function portrait(name: string) {
    const look = lookOf(original(name))
    const known = taken.get(name)
    if (known?.look === look) return known.picture
    if (known) forget(known.picture)

    const picture = queue.then(() => take(name)).catch(error => {
      console.error(error)
      return null
    })
    queue = picture
    taken.set(name, { look, picture })
    return picture
  }

  const forget = (picture: Promise<string | null>) => picture.then(url => { if (url) URL.revokeObjectURL(url) })

  function dispose() {
    taken.forEach(({ picture }) => forget(picture))
    exposed.dispose()
    printed.dispose()
    output.dispose()
  }

  return { portrait, dispose }
}
