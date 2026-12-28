import { expect, test } from '@playwright/test'
import * as THREE from 'three'
import { createLamps } from '../src/viewer/lamps'

function street(count: number) {
  const scene = new THREE.Scene()
  const row = Array.from({ length: count }, (_, index) => {
    const lamp = new THREE.PointLight('#ffffff', index + 1, 3)
    lamp.position.z = -2 * index
    scene.add(lamp)
    return lamp
  })
  const camera = new THREE.PerspectiveCamera(70, 1.6, 0.05, 1000)
  const lamps = createLamps(scene)
  let now = 0

  function walkTo(z: number, frames = 1) {
    camera.position.z = z
    camera.updateMatrixWorld()
    let fading = false
    for (let frame = 0; frame < frames; frame++) fading = lamps.follow(camera, now += 16)
    return fading
  }

  function drawn() {
    const lights: THREE.PointLight[] = []
    scene.traverseVisible(node => { if ((node as THREE.PointLight).isPointLight && node.layers.test(camera.layers)) lights.push(node as THREE.PointLight) })
    return lights
  }

  const strengths = () => drawn().map(({ intensity }) => intensity).filter(intensity => intensity > 0).sort((one, other) => one - other)

  return { row, walkTo, drawn, strengths }
}

test('the nearest lamps in view are lit, and the number of lights never changes', () => {
  const { row, walkTo, drawn, strengths } = street(12)
  expect(walkTo(1)).toBe(false)
  expect(strengths()).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
  const lights = drawn().length

  row[0].visible = false
  walkTo(1, 60)
  expect(strengths()).toEqual([2, 3, 4, 5, 6, 7, 8, 9])
  expect(drawn()).toHaveLength(lights)
})

test('a lamp that makes way for a nearer one fades instead of jumping, and then the view comes to rest', () => {
  const { row, walkTo, strengths } = street(9)
  walkTo(1)
  expect(strengths()).toEqual([1, 2, 3, 4, 5, 6, 7, 8])

  row[8].position.z = 0
  expect(walkTo(1)).toBe(true)
  expect(strengths()).not.toContain(8)
  expect(Math.max(...strengths())).toBeGreaterThan(7)
  expect(walkTo(1, 60)).toBe(false)
  expect(strengths()).toEqual([1, 2, 3, 4, 5, 6, 7, 9])
})
