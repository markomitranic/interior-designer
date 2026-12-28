import * as THREE from 'three'

type Lamp = THREE.PointLight | THREE.SpotLight

const MOST = 128
const TEXELS = 4
const EVERYWHERE = 1e6
const FARTHEST = 100
const NO_CONE = -2
const UNSEEN_BY_CAMERAS = 28
const CELLS = new THREE.Vector3(32, 16, 32)

const table = new THREE.DataTexture(new Float32Array(MOST * TEXELS * 4), TEXELS, MOST, THREE.RGBAFormat, THREE.FloatType)
table.clone = () => table
table.needsUpdate = true

const map = new THREE.Data3DTexture(new Uint32Array(CELLS.x * CELLS.y * CELLS.z * 4), CELLS.x, CELLS.y, CELLS.z)
Object.assign(map, { format: THREE.RGBAIntegerFormat, type: THREE.UnsignedIntType, internalFormat: 'RGBA32UI', unpackAlignment: 4 })
map.clone = () => map
map.needsUpdate = true

const corner = new THREE.Vector3()
corner.clone = () => corner
const cell = new THREE.Vector3(1, 1, 1)
cell.clone = () => cell

for (const { uniforms } of [THREE.ShaderLib.standard, THREE.ShaderLib.physical, THREE.ShaderLib.lambert, THREE.ShaderLib.phong, THREE.ShaderLib.toon]) {
  Object.assign(uniforms, { houseLamps: { value: table }, lampMap: { value: map }, lampCorner: { value: corner }, lampCell: { value: cell } })
}

THREE.ShaderChunk.lights_pars_begin += `
uniform highp sampler2D houseLamps;
uniform highp usampler3D lampMap;
uniform vec3 lampCorner;
uniform vec3 lampCell;
`

THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace('IncidentLight directLight;', `IncidentLight directLight;

#if defined( RE_Direct )
  vec3 litSpot = ( ( vec4( geometryPosition, 1.0 ) - viewMatrix[ 3 ] ) * viewMatrix ).xyz;
  ivec3 lampSpot = ivec3( floor( ( litSpot - lampCorner ) / lampCell ) );
  bool nearLamps = all( greaterThanEqual( lampSpot, ivec3( 0 ) ) ) && all( lessThan( lampSpot, ivec3( ${CELLS.toArray().join(', ')} ) ) );
  uvec4 reaching = nearLamps ? texelFetch( lampMap, lampSpot, 0 ) : uvec4( 0u );
  for ( int word = 0; word < 4; word ++ ) {
    uint bits = reaching[ word ];
    while ( bits != 0u ) {
      highp float lowest = float( bits & ( ~ bits + 1u ) );
      int lamp = word * 32 + int( floatBitsToUint( lowest ) >> 23 ) - 127;
      bits &= bits - 1u;
      vec4 place = texelFetch( houseLamps, ivec2( 0, lamp ), 0 );
      vec3 toLamp = place.xyz - litSpot;
      float away = length( toLamp );
      if ( away >= place.w ) continue;
      toLamp /= away;
      directLight.direction = ( viewMatrix * vec4( toLamp, 0.0 ) ).xyz;
      #if defined( STANDARD ) && ! defined( USE_CLEARCOAT )
        if ( dot( geometryNormal, directLight.direction ) <= 0.0 ) continue;
      #endif
      vec4 cone = texelFetch( houseLamps, ivec2( 2, lamp ), 0 );
      float inCone = cone.w == ${NO_CONE}.0 ? 1.0 : getSpotAttenuation( cone.w, texelFetch( houseLamps, ivec2( 3, lamp ), 0 ).x, dot( toLamp, cone.xyz ) );
      if ( inCone <= 0.0 ) continue;
      vec4 shine = texelFetch( houseLamps, ivec2( 1, lamp ), 0 );
      directLight.color = shine.rgb * inCone * getDistanceAttenuation( away, place.w, shine.w );
      directLight.visible = true;
      RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
    }
  }
#endif
`)

const isPoint = (node: THREE.Object3D): node is THREE.PointLight => (node as THREE.PointLight).isPointLight === true
const isSpot = (node: THREE.Object3D): node is THREE.SpotLight => (node as THREE.SpotLight).isSpotLight === true

const isPlain = (lamp: Lamp) => !lamp.castShadow && !(isSpot(lamp) && lamp.map)

const placeOf = (object: THREE.Object3D) => {
  object.updateWorldMatrix(true, false)
  return new THREE.Vector3().setFromMatrixPosition(object.matrixWorld)
}

function rowOf(lamp: Lamp) {
  const place = placeOf(lamp)
  const { r, g, b } = lamp.color
  const shine = [r, g, b].map(value => value * lamp.intensity)
  const row = [...place.toArray(), lamp.distance || EVERYWHERE, ...shine, lamp.decay]
  if (!isSpot(lamp)) return [...row, 0, 0, 0, NO_CONE, 0, 0, 0, 0]

  const facing = place.clone().sub(placeOf(lamp.target)).normalize()
  return [...row, ...facing.toArray(), Math.cos(lamp.angle), Math.cos(lamp.angle * (1 - lamp.penumbra)), 0, 0, 0]
}

const ROW = TEXELS * 4

function reaches(row: number[], spot: THREE.Vector3, slack: number) {
  const [x, y, z, reach] = row
  const [facingX, facingY, facingZ, coneCos] = row.slice(8)
  const [awayX, awayY, awayZ] = [x - spot.x, y - spot.y, z - spot.z]
  const away = Math.hypot(awayX, awayY, awayZ)
  if (away > reach + slack) return false
  if (coneCos === NO_CONE || away <= slack) return true
  const along = Math.acos(THREE.MathUtils.clamp((awayX * facingX + awayY * facingY + awayZ * facingZ) / away, -1, 1))
  return along - Math.asin(slack / away) <= Math.acos(coneCos)
}

function survey(rows: number[][]) {
  const bounds = new THREE.Box3()
  for (const [x, y, z, reach] of rows) bounds.union(new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(x, y, z), new THREE.Vector3().setScalar(Math.min(reach, FARTHEST) * 2)))
  corner.copy(bounds.min)
  bounds.getSize(cell).divide(CELLS)

  const cells = map.image.data as unknown as Uint32Array
  const slack = cell.length() / 2
  const spot = new THREE.Vector3()
  cells.fill(0)
  rows.forEach((row, lamp) => {
    for (let z = 0; z < CELLS.z; z++) for (let y = 0; y < CELLS.y; y++) for (let x = 0; x < CELLS.x; x++) {
      if (reaches(row, spot.set(x + 0.5, y + 0.5, z + 0.5).multiply(cell).add(corner), slack)) cells[((z * CELLS.y + y) * CELLS.x + x) * 4 + (lamp >> 5)] |= 1 << (lamp & 31)
    }
  })
  map.needsUpdate = true
}

let surveyed = ''

function write(lamps: Lamp[]) {
  const rows = lamps.slice(0, MOST).map(rowOf)
  const next = new Float32Array(MOST * ROW)
  next.set(rows.flat())
  const values = table.image.data as Float32Array
  if (next.every((value, index) => value === values[index])) return
  values.set(next)
  table.needsUpdate = true

  const places = rows.map(row => [...row.slice(0, 4), ...row.slice(8)]).join()
  if (places === surveyed) return
  surveyed = places
  survey(rows)
}

export function lightLamps(scene: THREE.Scene) {
  const lamps: Lamp[] = []
  scene.traverseVisible(node => {
    if (!(isPoint(node) || isSpot(node)) || !isPlain(node)) return
    node.layers.set(UNSEEN_BY_CAMERAS)
    if (node.intensity > 0) lamps.push(node)
  })
  write(lamps)
}

export const darkenLamps = () => write([])
