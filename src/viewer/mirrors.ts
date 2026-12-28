import * as THREE from 'three'

export type Reflections = { most: number, scale: number, blurred: boolean } | 'kept'

type Glass = { front: THREE.Plane, back: THREE.Plane, corners: THREE.Vector3[] }

type Sight = { seen: boolean, checked: boolean, frame: number, query: WebGLQuery | null }

type Pane = { mesh: THREE.Mesh, part: number, real: THREE.MeshStandardMaterial, glass: Glass }

type Mirror = Pane & { plane: THREE.Plane, around: THREE.Box3, sight: Sight }

type Group = { plane: THREE.Plane, mirrors: Mirror[], view: THREE.Matrix4, frame: THREE.Box2, glass: THREE.Box2 }

type Pictured = { mirror: Mirror, order: number, whole: boolean, picture: THREE.Texture, toPicture: THREE.Matrix4, edge: THREE.Vector2 }

const THICKEST = 0.02
const OFF_THE_GLASS = 0.001
const MOST_PIXELS = 2_000_000
const SMALLEST_PIXELS = 64 * 64
const STEP = 256
const MARGIN = 2
const KEPT_SCALE = 0.25
const MOST_KEPT = 3
const SCOUT_SCALE = 0.5
const BLUR = '0.06'
const BLUR_TAPS = 24
const ROUND_THE_CORNER = new THREE.Vector3(0.5, 0, 0.5)

const vertexShader = `
uniform mat4 toPicture;
varying vec4 vSpot;
void main() {
  vSpot = toPicture * modelMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const fragmentShader = `
uniform sampler2D picture;
uniform vec3 color;
uniform vec2 edge;
uniform bool blurred;
varying vec4 vSpot;
void main() {
  vec2 spot = vSpot.xy / vSpot.w;
  vec3 seen = vec3(0.0);
  if (blurred) {
    vec2 pixels = vec2(textureSize(picture, 0));
    float reach = min(edge.x * pixels.x, edge.y * pixels.y) * ${BLUR};
    for (int tap = 0; tap < ${BLUR_TAPS}; tap++) {
      float turn = float(tap) * 2.399963;
      float away = sqrt((float(tap) + 0.5) / float(${BLUR_TAPS})) * reach;
      vec2 near = spot + vec2(cos(turn), sin(turn)) * away / pixels;
      seen += textureLod(picture, clamp(near, vec2(0.0), edge), max(0.0, log2(reach * 0.4))).rgb / float(${BLUR_TAPS});
    }
  } else {
    seen = textureLod(picture, spot, 0.0).rgb;
  }
  gl_FragColor = vec4(seen * color, 1.0);
}
`

const scoutVertexShader = `
void main() {
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const scoutFragmentShader = `
uniform sampler2D depth;
uniform vec2 size;
void main() {
  if (gl_FragCoord.z > texture2D(depth, gl_FragCoord.xy / size).r) discard;
  gl_FragColor = vec4(1.0);
}
`

const isMirror = (material: THREE.Material | undefined) => material?.userData.mirror === true && !material.clippingPlanes?.length

const across = (box: THREE.Box3) => [box.min.x, box.max.x].flatMap(x => [box.min.y, box.max.y].flatMap(y => [box.min.z, box.max.z].map(z => new THREE.Vector3(x, y, z))))

function glassIn(geometry: THREE.BufferGeometry, part: number, grouped: boolean): Glass | null {
  const { index, attributes: { position } } = geometry
  const total = index?.count ?? position.count
  const ranges = grouped ? geometry.groups.filter(({ materialIndex }) => materialIndex === part) : [{ start: 0, count: total }]
  const corner = (at: number) => new THREE.Vector3().fromBufferAttribute(position, index ? index.getX(at) : at)
  const points: THREE.Vector3[] = []
  const facing = new THREE.Vector3()
  const triangle = new THREE.Triangle()
  let largest = 0

  for (const { start, count } of ranges) {
    for (let at = start; at + 2 < Math.min(start + count, total); at += 3) {
      triangle.set(corner(at), corner(at + 1), corner(at + 2))
      points.push(triangle.a.clone(), triangle.b.clone(), triangle.c.clone())
      if (triangle.getArea() <= largest) continue
      largest = triangle.getArea()
      triangle.getNormal(facing)
    }
  }
  if (!largest) return null

  const heights = points.map(point => point.dot(facing))
  const highest = heights.reduce((one, other) => Math.max(one, other))
  const lowest = heights.reduce((one, other) => Math.min(one, other))
  return {
    front: new THREE.Plane(facing.clone(), -highest),
    back: new THREE.Plane(facing.clone().negate(), lowest),
    corners: across(new THREE.Box3().setFromPoints(points)),
  }
}

const glasses = new WeakMap<THREE.BufferGeometry, Map<number, Glass | null>>()

function glassOf(mesh: THREE.Mesh, part: number): Glass | null {
  const { geometry, material, matrixWorld } = mesh
  const known = glasses.get(geometry) ?? new Map<number, Glass | null>()
  glasses.set(geometry, known)
  if (!known.has(part)) known.set(part, glassIn(geometry, part, Array.isArray(material)))
  const glass = known.get(part)
  if (!glass) return null

  mesh.updateWorldMatrix(true, false)
  const front = glass.front.clone().applyMatrix4(matrixWorld)
  const back = glass.back.clone().applyMatrix4(matrixWorld)
  const isFlat = Math.abs(front.constant + back.constant) < THICKEST
  return isFlat ? { front, back, corners: glass.corners.map(corner => corner.clone().applyMatrix4(matrixWorld)) } : null
}

function eachMirror(mesh: THREE.Mesh, visit: (part: number) => void) {
  if (mesh.isMesh) [mesh.material].flat().forEach((material, part) => { if (isMirror(material)) visit(part) })
}

export function bentMirrors(model: THREE.Object3D) {
  const bent = new Set<string>()
  model.traverse(node => eachMirror(node as THREE.Mesh, part => {
    if (glassOf(node as THREE.Mesh, part)) return
    let named: THREE.Object3D = node
    while (!named.name && named.parent) named = named.parent
    bent.add(named.name)
  }))
  return [...bent]
}

function reflectedView(camera: THREE.PerspectiveCamera, { normal, constant }: THREE.Plane) {
  const { x, y, z } = normal
  const reflection = new THREE.Matrix4().set(
    1 - 2 * x * x, -2 * x * y, -2 * x * z, -2 * x * constant,
    -2 * x * y, 1 - 2 * y * y, -2 * y * z, -2 * y * constant,
    -2 * x * z, -2 * y * z, 1 - 2 * z * z, -2 * z * constant,
    0, 0, 0, 1,
  )
  return reflection.multiply(camera.matrixWorld).multiply(new THREE.Matrix4().makeScale(-1, 1, 1))
}

const SCREEN = new THREE.Box2(new THREE.Vector2(-1, -1), new THREE.Vector2(1, 1))

function frameOf(corners: THREE.Vector3[], lens: THREE.Matrix4) {
  const spots = corners.map(({ x, y, z }) => new THREE.Vector4(x, y, z, 1).applyMatrix4(lens))
  if (spots.some(({ w }) => w <= 0)) return SCREEN.clone()
  return new THREE.Box2().setFromPoints(spots.map(({ x, y, w }) => new THREE.Vector2(x / w, y / w)))
}

function clipAt(lens: THREE.Matrix4, plane: THREE.Plane, view: THREE.Matrix4) {
  const { normal, constant } = plane.clone().applyMatrix4(view)
  const clip = new THREE.Vector4(normal.x, normal.y, normal.z, constant)
  const farthest = new THREE.Vector4(Math.sign(clip.x), Math.sign(clip.y), 1, 1).applyMatrix4(lens.clone().invert())
  clip.multiplyScalar(2 / clip.dot(farthest))
  lens.elements[2] = clip.x
  lens.elements[6] = clip.y
  lens.elements[10] = clip.z + 1
  lens.elements[14] = clip.w
}

const isSame = (one: Pane, other: Pane) => one.mesh === other.mesh && one.part === other.part

export function createMirrors(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
  const gl = renderer.getContext() as WebGL2RenderingContext
  const sights = new WeakMap<THREE.Mesh, Sight>()
  const pictures: THREE.WebGLRenderTarget[] = []
  const silver: THREE.ShaderMaterial[] = []
  const eye = new THREE.PerspectiveCamera()
  eye.matrixWorldAutoUpdate = false
  const box = new THREE.BoxGeometry()
  const blank = new THREE.MeshStandardMaterial({ color: '#a6aaab', metalness: 1, roughness: 1, side: THREE.DoubleSide })
  const scouting = new THREE.ShaderMaterial({
    uniforms: { depth: { value: null as THREE.Texture | null }, size: { value: new THREE.Vector2() } },
    vertexShader: scoutVertexShader,
    fragmentShader: scoutFragmentShader,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const scouts = new THREE.Scene()
  const lookout = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false })
  let watched: Mirror[] = []
  let kept: Pictured[] = []
  let frame = 0

  function sightOf(mesh: THREE.Mesh) {
    const sight = sights.get(mesh) ?? { seen: true, checked: false, frame, query: null }
    sights.set(mesh, sight)
    return sight
  }

  function look(sight: Sight) {
    if (sight.query && gl.getQueryParameter(sight.query, gl.QUERY_RESULT_AVAILABLE)) {
      sight.seen = gl.getQueryParameter(sight.query, gl.QUERY_RESULT)
      gl.deleteQuery(sight.query)
      sight.query = null
      sight.checked = true
    }
    if (sight.frame < frame - 1) Object.assign(sight, { seen: true, checked: false })
    sight.frame = frame
  }

  function panes() {
    const found: Pane[] = []
    scene.traverseVisible(node => eachMirror(node as THREE.Mesh, part => {
      const mesh = node as THREE.Mesh
      const glass = glassOf(mesh, part)
      if (glass) found.push({ mesh, part, real: [mesh.material].flat()[part] as THREE.MeshStandardMaterial, glass })
    }))
    return found
  }

  function wear({ mesh, part }: Pane, next: THREE.Material) {
    const { material } = mesh
    mesh.material = Array.isArray(material) ? material.map((other, index) => index === part ? next : other) : next
    return () => { mesh.material = material }
  }

  function mirrorsBefore(found: Pane[], camera: THREE.Camera) {
    const from = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld)
    const inView = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))

    return found.flatMap((pane): Mirror[] => {
      const { mesh, glass } = pane
      const plane = [glass.front, glass.back].find(side => side.distanceToPoint(from) > OFF_THE_GLASS)
      const box = new THREE.Box3().setFromPoints(glass.corners)
      if (!plane || !inView.intersectsBox(box)) return []
      return [{ ...pane, plane, around: box.expandByVector(ROUND_THE_CORNER), sight: sightOf(mesh) }]
    })
  }

  function inSight({ sight, around }: Mirror, camera: THREE.PerspectiveCamera) {
    return sight.seen || around.distanceToPoint(new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld)) < camera.near * 2
  }

  function sortByPlane(mirrors: Mirror[], camera: THREE.PerspectiveCamera) {
    const groups = new Map<string, Mirror[]>()
    for (const mirror of mirrors) {
      const { normal, constant } = mirror.plane
      const plane = [...normal.toArray(), constant].map(value => Math.round(value * 1000)).join()
      groups.set(plane, [...groups.get(plane) ?? [], mirror])
    }

    return [...groups.values()].map((mirrors): Group => {
      const { plane } = mirrors[0]
      const view = reflectedView(camera, plane)
      const lens = camera.projectionMatrix.clone().multiply(view.clone().invert())
      const glass = frameOf(mirrors.flatMap(({ glass }) => glass.corners), lens)
      return { plane, mirrors, view, frame: glass.clone().intersect(SCREEN), glass }
    })
  }

  const areaOf = ({ frame }: Group) => {
    const { x, y } = frame.getSize(new THREE.Vector2())
    return x * y
  }

  function pictureFor(order: number, width: number, height: number) {
    pictures[order] ??= new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })
    const picture = pictures[order]
    if (picture.width < width || picture.height < height) {
      picture.setSize(Math.max(picture.width, Math.ceil(width / STEP) * STEP), Math.max(picture.height, Math.ceil(height / STEP) * STEP))
    }
    picture.viewport.set(0, 0, width, height)
    picture.scissor.set(0, 0, width, height)
    picture.scissorTest = true
    return picture
  }

  function photograph({ plane, view, frame }: Group, camera: THREE.PerspectiveCamera, order: number, screen: THREE.Vector2, scale: number) {
    const size = frame.getSize(new THREE.Vector2())
    const wanted = size.clone().multiply(screen).multiplyScalar(0.5)
    wanted.multiplyScalar(Math.min(scale, Math.sqrt(MOST_PIXELS / (wanted.x * wanted.y)))).ceil()
    const picture = pictureFor(order, wanted.x + MARGIN * 2, wanted.y + MARGIN * 2)
    const middle = frame.getCenter(new THREE.Vector2())
    const spread = new THREE.Vector2(2 / size.x * wanted.x / picture.viewport.z, 2 / size.y * wanted.y / picture.viewport.w)

    eye.matrixWorld.copy(view)
    eye.matrixWorldInverse.copy(view).invert()
    eye.far = camera.far
    eye.projectionMatrix.copy(camera.projectionMatrix)
    clipAt(eye.projectionMatrix, new THREE.Plane(plane.normal, plane.constant - OFF_THE_GLASS), eye.matrixWorldInverse)
    eye.projectionMatrix.premultiply(new THREE.Matrix4().set(
      spread.x, 0, 0, -middle.x * spread.x,
      0, spread.y, 0, -middle.y * spread.y,
      0, 0, 1, 0,
      0, 0, 0, 1,
    ))
    eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert()

    renderer.setRenderTarget(picture)
    renderer.render(scene, eye)

    const { z: width, w: height } = picture.viewport
    const toPicture = new THREE.Matrix4().set(
      width / picture.width / 2, 0, 0, width / picture.width / 2,
      0, height / picture.height / 2, 0, height / picture.height / 2,
      0, 0, 1, 0,
      0, 0, 0, 1,
    ).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse)
    return { picture: picture.texture, toPicture, edge: new THREE.Vector2(width / picture.width, height / picture.height) }
  }

  function silverFor(order: number) {
    silver[order] ??= new THREE.ShaderMaterial({
      uniforms: { picture: { value: null }, toPicture: { value: new THREE.Matrix4() }, edge: { value: new THREE.Vector2() }, blurred: { value: false }, color: { value: new THREE.Color() } },
      vertexShader,
      fragmentShader,
    })
    return silver[order]
  }

  function scoutFor(order: number) {
    if (scouts.children[order]) return scouts.children[order]
    const scout = new THREE.Mesh(box, scouting)
    scout.frustumCulled = false
    scouts.add(scout)
    return scout
  }

  function send({ around, sight }: Mirror, order: number) {
    const scout = scoutFor(order)
    around.getCenter(scout.position)
    around.getSize(scout.scale)
    scout.visible = sight.query === null
    scout.onBeforeRender = () => {
      sight.query = gl.createQuery()
      gl.beginQuery(gl.ANY_SAMPLES_PASSED, sight.query!)
    }
    scout.onAfterRender = () => gl.endQuery(gl.ANY_SAMPLES_PASSED)
  }

  function watch(camera: THREE.Camera, depth: THREE.DepthTexture, screen: THREE.Vector2) {
    if (!watched.length) return
    scouts.children.forEach(scout => { scout.visible = false })
    watched.forEach(send)
    const { x, y } = scouting.uniforms.size.value.copy(screen).multiplyScalar(SCOUT_SCALE).ceil()
    lookout.setSize(x, y)
    scouting.uniforms.depth.value = depth
    renderer.setRenderTarget(lookout)
    renderer.render(scouts, camera)
  }

  function largest(mirrors: Mirror[], camera: THREE.PerspectiveCamera, screen: THREE.Vector2, most: number) {
    return sortByPlane(mirrors, camera)
      .filter(group => !group.frame.isEmpty() && areaOf(group) * screen.x * screen.y / 4 >= SMALLEST_PIXELS)
      .sort((one, other) => areaOf(other) - areaOf(one))
      .slice(0, most)
  }

  function takePicture(group: Group, camera: THREE.PerspectiveCamera, order: number, screen: THREE.Vector2, scale: number, whole: boolean): Pictured[] {
    const picture = photograph(group, camera, order, screen, scale)
    return group.mirrors.map(mirror => ({ mirror, order, whole, ...picture }))
  }

  function fillIn(mirrors: Mirror[], camera: THREE.PerspectiveCamera, screen: THREE.Vector2) {
    for (const group of largest(mirrors, camera, screen, MOST_KEPT)) {
      const known = kept.filter(({ mirror }) => group.mirrors.some(other => isSame(mirror, other)))
      if (known.length === group.mirrors.length && known.every(({ whole }) => whole)) continue

      const inView = new Set(kept.filter(({ mirror }) => mirrors.some(other => isSame(mirror, other))).map(({ order }) => order))
      const order = known[0]?.order ?? [...Array(MOST_KEPT).keys()].find(order => !inView.has(order))
      if (order === undefined) continue
      kept = [
        ...kept.filter(picture => picture.order !== order && !known.includes(picture)),
        ...takePicture({ ...group, frame: group.glass }, camera, order, screen, KEPT_SCALE, true),
      ]
    }
  }

  function reflect(camera: THREE.Camera, screen: THREE.Vector2, reflections: Reflections, live: boolean) {
    const found = panes()
    const undo = found.map(pane => wear(pane, blank))
    const showGlass = () => undo.reverse().forEach(step => step())
    if (live) {
      frame++
      watched = []
    }
    if (!(camera instanceof THREE.PerspectiveCamera)) return showGlass

    const mirrors = mirrorsBefore(found, camera)
    if (live) {
      for (const { sight } of mirrors) look(sight)
      watched = mirrors
    }

    if (reflections === 'kept') fillIn(mirrors.filter(({ sight }) => sight.checked && sight.seen), camera, screen)
    else kept = largest(live ? mirrors.filter(mirror => inSight(mirror, camera)) : mirrors, camera, screen, reflections.most)
      .flatMap((group, order) => takePicture(group, camera, order, screen, reflections.scale, SCREEN.containsBox(group.glass)))
    const blurred = reflections === 'kept' || reflections.blurred
    const standing = kept.filter(({ mirror }) => found.some(pane => isSame(pane, mirror)))
    standing.forEach(({ mirror, picture, toPicture, edge }, order) => {
      const shiny = silverFor(order)
      shiny.side = mirror.real.side
      shiny.uniforms.picture.value = picture
      shiny.uniforms.toPicture.value.copy(toPicture)
      shiny.uniforms.edge.value.copy(edge)
      shiny.uniforms.blurred.value = blurred
      shiny.uniforms.color.value.copy(mirror.real.color)
      undo.push(wear(mirror, shiny))
    })

    return showGlass
  }

  function dispose() {
    for (const picture of pictures) picture.dispose()
    for (const material of silver) material.dispose()
    box.dispose()
    blank.dispose()
    scouting.dispose()
    lookout.dispose()
  }

  return { reflect, watch, dispose }
}

export type Mirrors = ReturnType<typeof createMirrors>
