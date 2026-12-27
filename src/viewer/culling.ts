import * as THREE from 'three'

const MARGIN = 0.2
const NEAR = 0.5

type Probe = { piece: THREE.Object3D, box: THREE.Mesh, bounds: THREE.Box3, query: WebGLQuery, asked: boolean, waiting: boolean, hidden: boolean }

export function createCulling(renderer: THREE.WebGLRenderer) {
  const gl = renderer.getContext() as WebGL2RenderingContext
  const shape = new THREE.BoxGeometry(1, 1, 1)
  const ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide })
  const tests = new THREE.Scene()
  const probes = new Map<THREE.Object3D, Probe>()
  const centre = new THREE.Vector3()
  const size = new THREE.Vector3()

  function probeFor(piece: THREE.Object3D) {
    const known = probes.get(piece)
    if (known) return known

    const box = new THREE.Mesh(shape, ghost)
    box.matrixAutoUpdate = false
    const probe: Probe = { piece, box, bounds: new THREE.Box3(), query: gl.createQuery()!, asked: false, waiting: false, hidden: false }
    box.onBeforeRender = () => {
      probe.asked = true
      probe.waiting = true
      gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, probe.query)
    }
    box.onAfterRender = () => gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE)
    probes.set(piece, probe)
    return probe
  }

  function forget(probe: Probe) {
    if (probe.waiting) gl.getQueryParameter(probe.query, gl.QUERY_RESULT)
    gl.deleteQuery(probe.query)
    probe.box.removeFromParent()
    probes.delete(probe.piece)
  }

  function survey(pieces: THREE.Object3D[]) {
    const kept = new Set(pieces)
    for (const probe of probes.values()) if (!kept.has(probe.piece)) forget(probe)
    for (const piece of pieces) {
      const probe = probeFor(piece)
      probe.hidden = false
      probe.bounds.setFromObject(piece).expandByScalar(MARGIN)
      if (probe.bounds.isEmpty()) {
        probe.box.removeFromParent()
        continue
      }
      probe.bounds.getCenter(centre)
      probe.bounds.getSize(size)
      probe.box.matrix.compose(centre, new THREE.Quaternion(), size)
      tests.add(probe.box)
    }
    tests.updateMatrixWorld(true)
  }

  function hide() {
    const hidden = [...probes.values()].filter(({ hidden, piece }) => hidden && piece.visible).map(({ piece }) => piece)
    for (const piece of hidden) piece.visible = false
    return () => { for (const piece of hidden) piece.visible = true }
  }

  function test(camera: THREE.Camera, kept: THREE.Object3D[]) {
    const eye = camera.getWorldPosition(new THREE.Vector3())
    for (const probe of probes.values()) {
      if (probe.waiting && gl.getQueryParameter(probe.query, gl.QUERY_RESULT_AVAILABLE)) {
        probe.hidden = !gl.getQueryParameter(probe.query, gl.QUERY_RESULT)
        probe.waiting = false
      }
      const near = probe.bounds.distanceToPoint(eye) < NEAR || kept.includes(probe.piece)
      if (near) probe.hidden = false
      probe.box.visible = !probe.waiting && !near && probe.box.parent === tests
      probe.asked = false
    }

    const { autoClear, shadowMap } = renderer
    const recast = shadowMap.needsUpdate
    renderer.autoClear = false
    shadowMap.needsUpdate = false
    renderer.render(tests, camera)
    renderer.autoClear = autoClear
    shadowMap.needsUpdate = recast

    for (const probe of probes.values()) if (probe.box.visible && !probe.asked) probe.hidden = false
  }

  function dispose() {
    for (const probe of [...probes.values()]) forget(probe)
    shape.dispose()
    ghost.dispose()
  }

  return { survey, hide, test, dispose }
}

export type Culling = ReturnType<typeof createCulling>
