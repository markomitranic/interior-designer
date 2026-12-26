import * as THREE from 'three'
import { model } from './models.ts'
import { artwork, photo } from './textures.ts'

type Detail = 'near' | 'far'

export interface Tree {
  kind: Kind
  variant?: number
  detail?: Detail
  at?: THREE.Vector3Tuple
  tall: number
  slim?: number
  turn?: number
  tone?: string
}

interface Species {
  variants: number
  wood: THREE.Material
  leaves: THREE.Material
  tones: string[]
}

const LEAVES = ['#75874c', '#6b8047', '#808d52', '#667a45', '#8a9156']

const bark = (map: THREE.Texture, normalMap: THREE.Texture, extra: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ map, normalMap, roughness: 0.95, ...extra })
const foliage = (map: THREE.Texture) => new THREE.MeshStandardMaterial({ map, alphaTest: 0.4, vertexColors: true, roughness: 0.9 })

const [birchBark, birchRelief, furrowed, furrows, heart, lobed, needles] = await Promise.all([
  photo('bark-birch-colour.webp'),
  photo('bark-birch-normal.webp'),
  photo('bark-furrowed-colour.webp'),
  photo('bark-furrowed-normal.webp'),
  artwork('leaves-heart.webp'),
  artwork('leaves-oak.webp'),
  artwork('leaves-needles.webp'),
])
birchBark.repeat.set(1, 0.5)

const pale = bark(birchBark, birchRelief, { vertexColors: true })
const rough = bark(furrowed, furrows, { color: '#a39a8e' })
const heartLeaf = foliage(heart)

function paintedBothSides(geometry: THREE.BufferGeometry) {
  const front = geometry.index?.array ?? []
  const both = new Uint32Array(front.length * 2)
  both.set(front)
  for (let corner = 0; corner < front.length; corner += 3) both.set([front[corner], front[corner + 2], front[corner + 1]], front.length + corner)
  geometry.setIndex(new THREE.BufferAttribute(both, 1))
}

async function species(file: string, about: Species) {
  const grown = await model(`tree-${file}`)
  grown.traverse(part => part instanceof THREE.Mesh && part.name.endsWith('-leaves') && paintedBothSides(part.geometry))
  const shape = (variant: number, detail: Detail, part: 'wood' | 'leaves') => {
    const found = grown.getObjectByName(`${variant}-${detail}-${part}`)
    return found instanceof THREE.Mesh ? (found.geometry as THREE.BufferGeometry) : undefined
  }
  return { shape, ...about }
}

const [birch, linden, oak, spruce, apple] = await Promise.all([
  species('birch', { variants: 3, wood: pale, leaves: heartLeaf, tones: ['#a3b765', '#adbd6c', '#98ad5e'] }),
  species('linden', { variants: 2, wood: rough, leaves: heartLeaf, tones: LEAVES }),
  species('oak', { variants: 2, wood: rough, leaves: foliage(lobed), tones: LEAVES }),
  species('spruce', { variants: 2, wood: rough, leaves: foliage(needles), tones: ['#4b5f45', '#53664a', '#445a42'] }),
  species('apple', { variants: 1, wood: rough, leaves: heartLeaf, tones: ['#6a8742'] }),
])

export const SPECIES = { birch, linden, oak, spruce, apple }
export type Kind = keyof typeof SPECIES

export function trees(planted: Tree[]) {
  const alike = Map.groupBy(planted, ({ kind, variant = 0, detail = 'near' }) => `${kind} ${variant} ${detail}`)
  const pose = new THREE.Object3D()
  const color = new THREE.Color()

  return [...alike.values()].flatMap(group => {
    const [{ kind, variant = 0, detail = 'near' }] = group
    const { shape, wood, leaves, tones } = SPECIES[kind]
    const trunks = new THREE.InstancedMesh(shape(variant, detail, 'wood'), wood, group.length)
    const crowns = new THREE.InstancedMesh(shape(variant, detail, 'leaves'), leaves, group.length)

    group.forEach(({ at = [0, 0, 0], tall, slim = 1, turn = 0, tone = tones[0] }, index) => {
      pose.position.set(...at)
      pose.rotation.y = turn
      pose.scale.set(tall * slim, tall, tall * slim)
      pose.updateMatrix()
      trunks.setMatrixAt(index, pose.matrix)
      crowns.setMatrixAt(index, pose.matrix)
      crowns.setColorAt(index, color.set(tone))
    })

    return [trunks, crowns]
  })
}
