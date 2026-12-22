import * as THREE from 'three'

export function metresPerPixel(camera: THREE.Camera, canvas: HTMLCanvasElement, at: THREE.Vector3) {
  if (camera instanceof THREE.OrthographicCamera) return (camera.top - camera.bottom) / camera.zoom / canvas.clientHeight
  const eye = camera.getWorldPosition(new THREE.Vector3())
  return at.distanceTo(eye) * 2 * Math.tan(THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov) / 2) / canvas.clientHeight
}
