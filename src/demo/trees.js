import * as THREE from 'three'
import { model } from './models.js'
import { artwork, photo } from './textures.js'

const LEAVES = ['#75874c', '#6b8047', '#808d52', '#667a45', '#8a9156']

const bark = (map, normalMap, extra) => new THREE.MeshStandardMaterial({ map, normalMap, roughness: 0.95, ...extra })
const foliage = map => new THREE.MeshStandardMaterial({ map, alphaTest: 0.4, vertexColors: true, roughness: 0.9 })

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

function paintedBothSides(geometry) {
  const front = geometry.index.array
  const both = new Uint32Array(front.length * 2)
  both.set(front)
  for (let corner = 0; corner < front.length; corner += 3) both.set([front[corner], front[corner + 2], front[corner + 1]], front.length + corner)
  geometry.setIndex(new THREE.BufferAttribute(both, 1))
}

async function species(file, { variants, wood, leaves, tones }) {
  const grown = await model(`tree-${file}`)
  grown.traverse(part => part.name.endsWith('-leaves') && paintedBothSides(part.geometry))
  const shape = (variant, detail, part) => grown.getObjectByName(`${variant}-${detail}-${part}`)?.geometry
  return { shape, variants, wood, leaves, tones }
}

const [birch, linden, oak, spruce, apple] = await Promise.all([
  species('birch', { variants: 3, wood: pale, leaves: heartLeaf, tones: ['#a3b765', '#adbd6c', '#98ad5e'] }),
  species('linden', { variants: 2, wood: rough, leaves: heartLeaf, tones: LEAVES }),
  species('oak', { variants: 2, wood: rough, leaves: foliage(lobed), tones: LEAVES }),
  species('spruce', { variants: 2, wood: rough, leaves: foliage(needles), tones: ['#4b5f45', '#53664a', '#445a42'] }),
  species('apple', { variants: 1, wood: rough, leaves: heartLeaf, tones: ['#6a8742'] }),
])

export const SPECIES = { birch, linden, oak, spruce, apple }

export function trees(planted) {
  const alike = Map.groupBy(planted, ({ kind, variant = 0, detail = 'near' }) => `${kind} ${variant} ${detail}`)
  const pose = new THREE.Object3D()
  const color = new THREE.Color()

  return [...alike].flatMap(([key, group]) => {
    const [kind, variant, detail] = key.split(' ')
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
