import * as THREE from 'three'
import { birch, blades, cane, ceramicPrint, clay, earth, embers, endGrain, fiddleLeaf, flames, foliage, grain, grass, jute, leather, orangeAndBook, pottingMix, recordFace, sadeCover, vermiculite, weave, whiteJug } from './textures.js'

const matte = (color, roughness = 0.9, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra })
const metal = (color, roughness, shine = 2.5) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 1, envMapIntensity: shine })
const wood = (tone, seed, roughness = 0.5, repeat) => new THREE.MeshStandardMaterial({ map: grain(tone, seed, repeat), roughness })
const cloth = (tone, seed, repeat) => new THREE.MeshStandardMaterial({ map: weave(tone, seed, repeat), roughness: 1 })
const painting = map => new THREE.MeshStandardMaterial({ map, roughness: 0.8 })

export const plaster = matte('#e2d7c4', 0.95)
export const paint = matte('#f8f6f2', 0.6)
export const planks = ['#c9a37a', '#c29b70', '#cfac85', '#bd946a'].map((tone, index) => wood(tone, index + 3, 0.58))
export const subfloor = matte('#4a3a2c', 1)
export const plinth = matte('#d9d4cc', 0.95)

export const oak = wood('#c8a37a', 41)
export const ash = wood('#ddc4a0', 43, 0.45)
export const ashSolid = matte('#d6bb94', 0.5)
export const beech = wood('#b98a56', 51, 0.42)
export const walnut = wood('#5a3820', 47, 0.4)
export const plywoodEdge = matte('#d8c3a0', 0.6)

export const fabric = cloth('#d6cfc3', 5, [5, 5])
export const linen = cloth('#e9e3d8', 6)
export const cognac = new THREE.MeshStandardMaterial({ map: leather('#7e4a2a', 12), roughness: 0.5 })
export const jutes = new THREE.MeshStandardMaterial({ map: jute(13, [9, 6]), roughness: 1 })
export const canework = new THREE.MeshStandardMaterial({ map: cane([20, 20]), roughness: 0.55, alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide })
export const caneSpline = matte('#c49b62', 0.5)

export const chrome = metal('#f4f4f4', 0.08, 4)
export const brass = metal('#d9b46a', 0.28)
export const aluminium = metal('#c9c9c9', 0.35)
export const blackened = matte('#232120', 0.55, { metalness: 0.4 })

export const lacquer = matte('#f6f5f1', 0.5, { side: THREE.DoubleSide })
export const lacquerGlow = matte('#f6f5f1', 0.6, { side: THREE.DoubleSide, emissive: '#fff0de', emissiveIntensity: 0.9 })
export const lacquerLit = matte('#f6f5f1', 0.6, { side: THREE.DoubleSide, emissive: '#fff0de', emissiveIntensity: 1.8 })
export const enamelRed = matte('#c2412d', 0.5, { side: THREE.DoubleSide, emissive: '#c2412d', emissiveIntensity: 0.4 })
export const enamelBlue = matte('#4f7fc2', 0.5, { side: THREE.DoubleSide, emissive: '#4f7fc2', emissiveIntensity: 0.35 })
export const plum = matte('#7a5a7e', 0.45, { metalness: 0.3 })
export const cord = matte('#1d1c1b', 0.85)
export const vinyl = matte('#141312', 0.3)
export const record = new THREE.MeshStandardMaterial({ map: recordFace(), roughness: 0.28 })
export const deckBlack = matte('#1a1a1a', 0.62)
export const felt = cloth('#262626', 61, [7, 7])
export const sadeSleeve = painting(sadeCover())
export const sleeveCard = matte('#ddd3c2', 0.9)

export const ceramics = ['#efe9df', '#d9cbb6', '#7f8d80', '#c98f6d', '#3d4148'].map(color => matte(color, 0.35))
export const stoneware = matte('#ebe3d4', 0.6)
export const glass = new THREE.MeshStandardMaterial({ color: '#dfeaf0', roughness: 0.05, transparent: true, opacity: 0.18, depthWrite: false })
export const glow = new THREE.MeshStandardMaterial({ color: '#fff3df', emissive: '#ffcf8f', emissiveIntensity: 1.4, roughness: 1, side: THREE.DoubleSide })

export const stoveIron = matte('#454340', 0.5, { metalness: 0.15 })
export const firebox = new THREE.MeshStandardMaterial({ map: vermiculite(67), roughness: 1, side: THREE.BackSide })
export const ember = new THREE.MeshStandardMaterial({ color: '#17110d', emissive: '#ffffff', emissiveMap: embers(71), emissiveIntensity: 0.9, roughness: 1 })
export const charred = matte('#1c1814', 1)
export const flame = new THREE.MeshBasicMaterial({ map: flames(79), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide })
export const ceramicGlass = new THREE.MeshStandardMaterial({ map: ceramicPrint(), transparent: true, depthWrite: false, roughness: 0.04, envMapIntensity: 0.5 })
export const firewood = [new THREE.MeshStandardMaterial({ map: endGrain(), roughness: 0.9 }), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })]

export const books = ['#7e8f7a', '#c9a27c', '#3f4a5a', '#d9cdb8', '#a8674b', '#e6e0d4', '#5b6b61', '#b88f6a', '#8d4a3c', '#2f3b33', '#c8b48a', '#6d7f93']
export const sleeves = ['#d8c9a8', '#2c2c2c', '#c24a31', '#e6e0d4', '#4a6b82', '#d79b3d', '#7d8c6a', '#1f2a38', '#b8b0a2', '#8a3b2f']
export const whiteJugPrint = painting(whiteJug())
export const orangeAndBookPrint = painting(orangeAndBook())

export const figLeaf = new THREE.MeshStandardMaterial({ map: fiddleLeaf(31), roughness: 0.36, side: THREE.DoubleSide })
export const figBark = matte('#7a6b5b', 0.85)
export const terracotta = new THREE.MeshStandardMaterial({ map: clay(37, [4, 1]), roughness: 0.92 })
export const pottingSoil = new THREE.MeshStandardMaterial({ map: pottingMix(33), roughness: 1 })
export const soil = matte('#3d3129', 1)
export const stem = matte('#5a4632', 0.9)

export const lawn = new THREE.MeshStandardMaterial({ map: grass(17, [17, 14]), alphaMap: blades(18, [22, 18]), alphaTest: 0.5, vertexColors: true, depthWrite: false, roughness: 0.85 })
export const sod = new THREE.MeshStandardMaterial({ map: earth(21, [30, 1]), roughness: 1 })
export const hedgeTones = ['#4f6b38', '#5b7a40', '#46602f', '#6a8746']
export const birchTones = ['#8fa64f', '#a0b65c', '#7d9843', '#b2bf68']
export const lavenderLeafTones = ['#8d9a7e', '#7f8d70', '#98a48a']
export const hedge = new THREE.MeshStandardMaterial({ map: foliage(19, '#4b6636'), roughness: 0.9 })
export const bark = new THREE.MeshStandardMaterial({ map: birch(23), roughness: 0.8 })
export const lavenderTones = ['#8a78b8', '#9d8cc8', '#7b69a8']
export const larch = wood('#a98f73', 29, 0.75)
export const flagstone = matte('#b9b3a8', 0.9)
