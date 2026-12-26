import * as THREE from 'three'
import * as look from '../materials.ts'
import { model } from '../models.ts'
import { about, named, place } from '../shapes.ts'

const finishes: Record<string, THREE.Material> = {
  leather: look.cognac,
  seat_shell: look.walnut,
  back_shells: look.walnut,
  base: look.blackened,
  glides: look.powderBlack,
}

async function herman(file: string) {
  const scene = await model(file)
  scene.traverse(part => {
    if (part instanceof THREE.Mesh) part.material = finishes[part.name]
  })
  return scene
}

const [chair, ottoman] = await Promise.all([herman('eames-lounge-chair'), herman('eames-ottoman')])

export function eamesLounge() {
  return about(named('Eames lounge chair and ottoman 84×85', [
    chair.clone(),
    place(ottoman.clone(), [0, 0, 1]),
  ]), {
    heldBy: 'floor',
    kind: 'Seating',
    facts: { Maker: 'Herman Miller', Designer: 'Charles and Ray Eames, 1956', Finish: 'Walnut and cognac leather' },
    links: { 'Herman Miller': 'https://www.hermanmiller.com/products/seating/lounge-seating/eames-lounge-chair-and-ottoman/' },
  })
}
