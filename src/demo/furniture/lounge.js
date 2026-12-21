import * as look from '../materials.js'
import { model } from '../models.js'
import { named, place } from '../shapes.js'

const finishes = {
  leather: look.cognac,
  seat_shell: look.walnut,
  back_shells: look.walnut,
  base: look.blackened,
  glides: look.powderBlack,
}

async function herman(file) {
  const scene = await model(file)
  scene.traverse(part => {
    if (part.isMesh) part.material = finishes[part.name]
  })
  return scene
}

const [chair, ottoman] = await Promise.all([herman('eames-lounge-chair'), herman('eames-ottoman')])

export function eamesLounge(x, z, turn) {
  return named('Eames lounge chair and ottoman 84×85', [
    chair.clone(),
    place(ottoman.clone(), [0, 0, 1]),
  ], [x, z], turn)
}
