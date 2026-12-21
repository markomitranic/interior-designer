import * as THREE from 'three'
import { artwork, barkMulch, birch, blades, cane, ceramicPrint, clay, earth, embers, endGrain, fiddleLeaf, flames, foliage, grass, jute, pageEdges, pottingMix, recordFace, spines, surface, vermiculite, yellowBricks } from './textures.js'

const [oakVeneer, whiteOakVeneer, walnutVeneer, oakPlanks, plasterWall, renderWall, linenWeave, leatherHide, deckBoards] = await Promise.all([
  surface('oak-veneer', 1.83),
  surface('white-oak-veneer', 0.5),
  surface('walnut-veneer', 1.8),
  surface('wood-floor', 1.7),
  surface('painted-plaster-wall', 2),
  surface('plastered-wall', 2.23),
  surface('rough-linen', 0.27),
  surface('brown-leather', 0.4),
  surface('larch-deck', 2.25),
])

const [bitumen, voileWeave, boucleCheck] = await Promise.all([
  surface('asphalt', 1.5),
  surface('voile', 0.27),
  surface('wool-boucle', 0.35),
])

const [velvetPile, corduroyRib] = await Promise.all([
  surface('velvet', 0.28),
  surface('corduroy', 0.27),
])

const [sadeDiamondLife, hvidKande, krukkeOgFrugter] = await Promise.all([
  artwork('sade-diamond-life.webp'),
  artwork('lundstrom-hvid-kande-appelsin-og-bog.webp'),
  artwork('lundstrom-krukke-og-frugter.webp'),
])

const relief = ({ normalMap, roughnessMap, aoMap }) => ({ normalMap, roughnessMap, aoMap })

const matte = (color, roughness = 0.9, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra })
const metal = (color, roughness, shine = 2.5) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 1, envMapIntensity: shine })
const finished = (photographed, extra = {}) => new THREE.MeshStandardMaterial({ ...photographed, ...extra })
const cloth = color => new THREE.MeshStandardMaterial({ ...relief(linenWeave), color, roughness: 1 })
const painting = map => new THREE.MeshStandardMaterial({ map, roughness: 0.75 })

export const plaster = finished(relief(plasterWall), { color: '#ebe4d8', normalScale: new THREE.Vector2(0.5, 0.5) })
export const paint = matte('#f8f6f2', 0.6)
export const enamel = matte('#f3f2ee', 0.3)
export const radiatorFins = matte('#8f8d89', 0.7, { metalness: 0.3, side: THREE.DoubleSide })
export const plastic = matte('#f6f5f2', 0.42)
export const oakFloor = finished(oakPlanks, { color: '#fff1e2' })
export const plinth = finished(relief(renderWall), { color: '#a9a39a' })
export const brick = new THREE.MeshStandardMaterial({ ...yellowBricks(5), roughness: 0.88 })
export const teak = finished(walnutVeneer, { color: '#e0a272' })
export const walnut = finished(walnutVeneer, { color: '#8a6450', side: THREE.DoubleSide })
export const cognac = finished(leatherHide, { color: '#d08a5c' })
export const fascia = matte('#2b2724', 0.7)
export const stainedTimber = finished(walnutVeneer, { color: '#7a5a46' })
export const soffit = finished(oakPlanks, { color: '#f3dfc6' })
export const roofFelt = finished(bitumen, { color: '#8a8784' })
export const zinc = new THREE.MeshStandardMaterial({ color: '#a7aaa8', roughness: 0.55, metalness: 1, envMapIntensity: 1.2, side: THREE.DoubleSide })

export const oak = finished(oakVeneer, { color: '#f4ebe0' })
export const ashSolid = finished(whiteOakVeneer, { color: '#f0dcc0' })
export const beech = finished(oakVeneer, { color: '#f0c896' })

export const voile = finished(relief(voileWeave), { color: '#efe8dc', roughness: 1, side: THREE.DoubleSide })
export const boucle = finished(boucleCheck, { roughness: 1, side: THREE.DoubleSide })
export const velvet = finished(relief(velvetPile), { color: '#9c4a2e' })
export const corduroy = finished(corduroyRib)
export const navyLinen = cloth('#3a4658')
export const coir = new THREE.MeshStandardMaterial({ map: jute(17, [9, 9]), color: '#c08c55', roughness: 1 })
export const canework = new THREE.MeshStandardMaterial({ map: cane([20, 20]), roughness: 0.55, alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide })
export const caneSpline = matte('#c49b62', 0.5)

export const chrome = metal('#f4f4f4', 0.08, 4)
export const brass = metal('#d9b46a', 0.28)
export const steel = metal('#d6d8da', 0.32, 3)
export const aluminium = metal('#c9c9c9', 0.35)
export const blackened = matte('#232120', 0.55, { metalness: 0.4 })
export const powderBlack = matte('#1d1d1e', 0.62, { metalness: 0.25 })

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
export const felt = cloth('#262626')
export const sadeSleeve = painting(sadeDiamondLife)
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

export const bookCloth = new THREE.MeshStandardMaterial({ map: spines(11), roughness: 0.78 })
export const bookPages = new THREE.MeshStandardMaterial({ map: pageEdges(12), roughness: 0.95 })
export const sleeves = ['#d8c9a8', '#2c2c2c', '#c24a31', '#e6e0d4', '#4a6b82', '#d79b3d', '#7d8c6a', '#1f2a38', '#b8b0a2', '#8a3b2f']
export const hvidKandePrint = painting(hvidKande)
export const krukkeOgFrugterPrint = painting(krukkeOgFrugter)
export const passepartout = matte('#f4f0e8', 0.95)
export const pictureGlass = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.02, transparent: true, opacity: 0.05, depthWrite: false })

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
export const deckBoard = finished(deckBoards)
export const flagstone = matte('#b9b3a8', 0.9)
export const figLeaf = new THREE.MeshStandardMaterial({ map: fiddleLeaf(31), roughness: 0.36, side: THREE.DoubleSide })
export const figBark = matte('#7a6b5b', 0.85)
export const terracotta = new THREE.MeshStandardMaterial({ map: clay(37, [4, 1]), roughness: 0.92 })
export const pottingSoil = new THREE.MeshStandardMaterial({ map: pottingMix(33), roughness: 1 })

export const ral9010 = finished(relief(oakVeneer), { color: '#f1ece1' })
export const tarredBoards = finished(walnutVeneer, { color: '#3d3a38' })
export const galvanised = metal('#b9bcbc', 0.5, 1.5)

export const road = finished(bitumen, { color: '#85878a' })
export const pavingFlag = finished(relief(renderWall), { color: '#a4a39e' })
export const granite = finished(relief(renderWall), { color: '#8e8c88' })
export const verge = new THREE.MeshStandardMaterial({ map: grass(29, [0.4, 0.4]), color: '#a3ab88', roughness: 0.95 })

export const leafBase = (tone, seed) => new THREE.MeshStandardMaterial({ map: foliage(seed, tone), roughness: 0.9 })
export const boxTones = ['#3f5a2c', '#4a6633', '#36502a', '#52703a']
export const rhododendronTones = ['#2f4a2a', '#38542f', '#2b4326', '#40603a']
export const hydrangeaTones = ['#5b7a3e', '#668845', '#527236']
export const annabelleTones = ['#f1f2e4', '#e6ebd2', '#f6f4ea', '#dfe6c8']
export const grassTones = ['#7d8a5a', '#8b9662', '#6f7d50', '#98a06a']
export const plumeTones = ['#cdbfa6', '#d8c9ae', '#bfae94']
export const appleLeafTones = ['#5e7d3a', '#6a8742', '#55743a', '#4d6a33']
export const ingridMarie = ['#b5372b', '#c4442d', '#a8332a', '#c9692f']
export const appleBark = matte('#5d5249', 0.95)
export const mulch = new THREE.MeshStandardMaterial({ map: barkMulch(37, [2, 2]), roughness: 1 })

export const bikeGreen = matte('#2c4638', 0.32, { metalness: 0.35, side: THREE.DoubleSide })
export const rubber = matte('#1b1b1b', 0.85)
export const saddleLeather = finished(leatherHide, { color: '#9a5b34' })
export const reflector = matte('#b3221a', 0.3, { emissive: '#3a0805' })
