import * as THREE from 'three'
import { plasterIn } from './materials.js'
import { surface } from './textures.js'

const [whiteTiles, marbleChecks] = await Promise.all([
  surface('white-tiles', 1),
  surface('marble-checks', 2.1),
])

function about(material, details) {
  material.userData.about = details
  return material
}

const farrowBall = (page, color, note) => about(plasterIn(color), {
  kind: 'Paint',
  note,
  facts: { Maker: 'Farrow & Ball', Colour: color },
  links: { 'Farrow & Ball': `https://www.farrow-ball.com/paint/${page}` },
})

const laid = (textures, details) => about(new THREE.MeshStandardMaterial(textures), { kind: 'Tiles', ...details })

export const finishes = {
  'School House White No.291': farrowBall('school-house-white', '#E3DED0', 'A soft off-white that stays warm in shade.'),
  'Setting Plaster No.231': farrowBall('setting-plaster', '#D9C0AE', 'The dusty pink of fresh plaster.'),
  'Red Earth No.64': farrowBall('red-earth', '#BF7B69', 'Warm terracotta. Goes with the teak.'),
  'Green Smoke No.47': farrowBall('green-smoke', '#6F7B71', 'A smoky green, darker in the evening.'),
  'Hague Blue No.30': farrowBall('hague-blue', '#3F4D57', 'A deep blue for one wall, or all of them.'),
  'White tiles 12.5×12.5': laid(whiteTiles, { note: 'Glazed, with a grey joint.' }),
  'Marble checks 35×35': laid(marbleChecks, { note: 'Black and rose marble, for a floor.' }),
}
