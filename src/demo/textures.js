import * as THREE from 'three'
import { random } from './shapes.js'

function painted(width, height, paint, [across, along] = [1, 1]) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  paint(canvas.getContext('2d'), width, height)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.anisotropy = 8
  texture.repeat.set(across, along)
  return texture
}

export function grain(tone, seed, repeat) {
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
  }, repeat)
}

export function weave(tone, seed, repeat = [3, 3]) {
  const next = random(seed)

  return painted(256, 256, (pen, width, height) => {
    pen.fillStyle = tone
    pen.fillRect(0, 0, width, height)

    for (let y = 0; y < height; y += 2) {
      pen.fillStyle = `rgba(0, 0, 0, ${next() * 0.08})`
      pen.fillRect(0, y, width, 1)
    }

    for (let x = 0; x < width; x += 2) {
      pen.fillStyle = `rgba(255, 255, 255, ${next() * 0.08})`
      pen.fillRect(x, 0, 1, height)
    }

    for (let fleck = 0; fleck < 900; fleck++) {
      pen.fillStyle = next() < 0.5 ? 'rgba(0, 0, 0, 0.06)' : 'rgba(255, 255, 255, 0.07)'
      pen.fillRect(next() * width, next() * height, 1 + next() * 3, 1)
    }
  }, repeat)
}

export function cane(repeat) {
  return painted(128, 128, (pen, size) => {
    const strand = (from, to, width, tone) => {
      pen.strokeStyle = tone
      pen.lineWidth = width
      pen.beginPath()
      pen.moveTo(...from)
      pen.lineTo(...to)
      pen.stroke()
    }

    for (const at of [0, 64, 128]) {
      strand([at, 0], [at, size], 15, '#d2b27f')
      strand([0, at], [size, at], 15, '#dcc08f')
    }

    for (let at = -size; at <= size * 2; at += 64) {
      strand([at, 0], [at + size, size], 9, '#c9a56e')
      strand([at, size], [at + size, 0], 9, '#c19b63')
    }
  }, repeat)
}

export function jute(seed, repeat) {
  const next = random(seed)

  return painted(256, 256, (pen, size) => {
    pen.fillStyle = '#9c8a6c'
    pen.fillRect(0, 0, size, size)

    const cell = 32
    for (let row = 0; row < size / cell; row++) {
      for (let column = 0; column < size / cell; column++) {
        const flat = (row + column) % 2 === 0

        for (let cord = 0; cord < 4; cord++) {
          const light = 165 + Math.floor(next() * 40)
          pen.fillStyle = `rgb(${light + 12}, ${light}, ${light - 32})`
          pen.beginPath()
          const offset = cord * 8 + 4
          const x = column * cell + (flat ? cell / 2 : offset)
          const y = row * cell + (flat ? offset : cell / 2)
          pen.ellipse(x, y, flat ? 15 : 3.4, flat ? 3.4 : 15, 0, 0, Math.PI * 2)
          pen.fill()
        }
      }
    }

    for (let fiber = 0; fiber < 1400; fiber++) {
      pen.strokeStyle = next() < 0.5 ? 'rgba(60, 40, 15, 0.18)' : 'rgba(255, 240, 200, 0.16)'
      pen.lineWidth = 0.7
      const x = next() * size
      const y = next() * size
      const angle = next() * Math.PI
      pen.beginPath()
      pen.moveTo(x, y)
      pen.lineTo(x + Math.cos(angle) * 5, y + Math.sin(angle) * 5)
      pen.stroke()
    }
  }, repeat)
}

export function leather(tone, seed) {
  const next = random(seed)

  return painted(512, 512, (pen, size) => {
    pen.fillStyle = tone
    pen.fillRect(0, 0, size, size)

    for (let patch = 0; patch < 140; patch++) {
      const x = next() * size
      const y = next() * size
      const reach = 20 + next() * 70
      const shade = pen.createRadialGradient(x, y, 0, x, y, reach)
      const color = next() < 0.5 ? '40, 18, 5' : '255, 220, 170'
      shade.addColorStop(0, `rgba(${color}, ${0.02 + next() * 0.03})`)
      shade.addColorStop(1, `rgba(${color}, 0)`)
      pen.fillStyle = shade
      pen.fillRect(x - reach, y - reach, reach * 2, reach * 2)
    }

    for (let pore = 0; pore < 9000; pore++) {
      pen.fillStyle = next() < 0.5 ? 'rgba(0, 0, 0, 0.07)' : 'rgba(255, 255, 255, 0.05)'
      pen.fillRect(next() * size, next() * size, 1.5, 1.5)
    }
  })
}

export function grass(seed, repeat) {
  const next = random(seed)

  return painted(512, 512, (pen, size) => {
    pen.fillStyle = '#76894f'
    pen.fillRect(0, 0, size, size)

    for (let blade = 0; blade < 14000; blade++) {
      const x = next() * size
      const y = next() * size
      const angle = -Math.PI / 2 + (next() - 0.5) * 1.2
      const length = 4 + next() * 9
      const green = 120 + Math.floor(next() * 60)
      pen.strokeStyle = `rgba(${green - 30}, ${green}, ${Math.floor(green * 0.55)}, 0.5)`
      pen.lineWidth = 1 + next()
      pen.beginPath()
      pen.moveTo(x, y)
      pen.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length)
      pen.stroke()
    }
  }, repeat)
}

export function foliage(seed, tone, repeat = [2, 2]) {
  const next = random(seed)

  return painted(256, 256, (pen, size) => {
    pen.fillStyle = tone
    pen.fillRect(0, 0, size, size)

    for (let leaf = 0; leaf < 2600; leaf++) {
      const light = next()
      pen.fillStyle = light < 0.5 ? `rgba(20, 40, 15, ${0.25 + light * 0.4})` : `rgba(170, 200, 110, ${(light - 0.5) * 0.5})`
      pen.beginPath()
      pen.ellipse(next() * size, next() * size, 2 + next() * 4, 1 + next() * 2, next() * Math.PI, 0, Math.PI * 2)
      pen.fill()
    }
  }, repeat)
}

export function birch(seed) {
  const next = random(seed)

  return painted(128, 512, (pen, width, height) => {
    pen.fillStyle = '#ece8df'
    pen.fillRect(0, 0, width, height)

    for (let mark = 0; mark < 70; mark++) {
      pen.fillStyle = `rgba(30, 28, 25, ${0.4 + next() * 0.5})`
      pen.fillRect(next() * width, next() * height, 6 + next() * 30, 1 + next() * 4)
    }
  })
}

function contour(pen, points, fill) {
  pen.beginPath()
  pen.moveTo(...points[0])
  for (const point of points.slice(1)) pen.lineTo(...point)
  pen.closePath()
  pen.fillStyle = fill
  pen.fill()
  pen.strokeStyle = '#2f2a26'
  pen.lineWidth = 4
  pen.stroke()
}

export function whiteJug() {
  const texture = painted(400, 520, pen => {
    contour(pen, [[0, 0], [400, 0], [400, 300], [0, 330]], '#7f97a6')
    contour(pen, [[220, 0], [400, 0], [400, 260], [250, 300]], '#c9a45e')
    contour(pen, [[0, 330], [400, 290], [400, 520], [0, 520]], '#8c5c3c')
    contour(pen, [[40, 360], [330, 320], [370, 470], [70, 500]], '#ece6da')
    contour(pen, [[150, 170], [250, 170], [262, 230], [280, 330], [255, 400], [140, 400], [118, 330], [135, 230]], '#f4f0e8')
    contour(pen, [[140, 230], [190, 230], [180, 400], [140, 400], [118, 330]], '#d5d3cc')
    contour(pen, [[250, 200], [310, 215], [300, 300], [268, 300], [285, 260], [258, 240]], '#f4f0e8')
    contour(pen, [[150, 170], [120, 150], [175, 160]], '#f4f0e8')
    contour(pen, [[60, 410], [110, 395], [115, 440], [65, 450]], '#c3462f')
    contour(pen, [[300, 380], [345, 372], [352, 420], [305, 428]], '#e1a23a')
  })
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping
  return texture
}

export function orangeAndBook() {
  const texture = painted(400, 520, pen => {
    contour(pen, [[0, 0], [400, 0], [400, 280], [0, 250]], '#c9a45e')
    contour(pen, [[0, 0], [170, 0], [140, 260], [0, 250]], '#3f5873')
    contour(pen, [[0, 250], [400, 280], [400, 520], [0, 520]], '#6f4a33')
    contour(pen, [[50, 300], [260, 270], [300, 400], [80, 440]], '#e8e1d1')
    contour(pen, [[80, 440], [300, 400], [302, 420], [84, 462]], '#b44a35')
    for (let page = 0; page < 5; page++) {
      pen.strokeStyle = '#9a8f7c'
      pen.lineWidth = 2
      pen.beginPath()
      pen.moveTo(90 + page * 4, 305 + page * 26)
      pen.lineTo(255 + page * 6, 282 + page * 24)
      pen.stroke()
    }

    pen.beginPath()
    pen.arc(300, 220, 62, 0, Math.PI * 2)
    pen.fillStyle = '#e2742a'
    pen.fill()
    pen.strokeStyle = '#2f2a26'
    pen.lineWidth = 4
    pen.stroke()
    contour(pen, [[300, 158], [362, 220], [300, 282], [330, 220]], '#c55a1c')
    contour(pen, [[290, 160], [300, 140], [318, 150]], '#4f6b3f')
  })
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping
  return texture
}
