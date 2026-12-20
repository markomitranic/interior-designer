import * as THREE from 'three'
import { random } from './shapes.js'

function painted(width, height, paint) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  paint(canvas.getContext('2d'), width, height)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.anisotropy = 8
  return texture
}

export function grain(tone, seed) {
  const next = random(seed)

  return painted(1024, 128, (pen, width, height) => {
    pen.fillStyle = tone
    pen.fillRect(0, 0, width, height)

    for (let line = 0; line < 90; line++) {
      const y = next() * height
      const swell = 1 + next() * 4
      const stretch = 120 + next() * 260
      const phase = next() * Math.PI * 2
      const dark = next() < 0.65

      pen.strokeStyle = dark ? `rgba(92, 58, 28, ${0.04 + next() * 0.12})` : `rgba(255, 244, 226, ${0.04 + next() * 0.1})`
      pen.lineWidth = 0.6 + next() * 2.2
      pen.beginPath()
      for (let x = -8; x <= width + 8; x += 8) pen.lineTo(x, y + Math.sin(x / stretch + phase) * swell)
      pen.stroke()
    }

    for (let knot = 0; knot < 2; knot++) {
      if (next() < 0.5) continue
      const x = next() * width
      const y = next() * height
      for (let ring = 0; ring < 5; ring++) {
        pen.strokeStyle = `rgba(92, 58, 28, ${0.12 - ring * 0.02})`
        pen.lineWidth = 1
        pen.beginPath()
        pen.ellipse(x, y, 6 + ring * 7, 2 + ring * 2.2, 0, 0, Math.PI * 2)
        pen.stroke()
      }
    }
  })
}

export function weave(tone, seed) {
  const next = random(seed)

  const texture = painted(256, 256, (pen, width, height) => {
    pen.fillStyle = tone
    pen.fillRect(0, 0, width, height)

    for (let y = 0; y < height; y += 2) {
      pen.fillStyle = `rgba(0, 0, 0, ${next() * 0.05})`
      pen.fillRect(0, y, width, 1)
    }

    for (let x = 0; x < width; x += 2) {
      pen.fillStyle = `rgba(255, 255, 255, ${next() * 0.05})`
      pen.fillRect(x, 0, 1, height)
    }

    for (let fleck = 0; fleck < 900; fleck++) {
      pen.fillStyle = next() < 0.5 ? 'rgba(0, 0, 0, 0.06)' : 'rgba(255, 255, 255, 0.07)'
      pen.fillRect(next() * width, next() * height, 1 + next() * 3, 1)
    }
  })

  texture.repeat.set(3, 3)
  return texture
}
