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
  const edges = ['#a47744', '#ad8250', '#9d7140', '#b0864f']
  const faces = ['#dcba80', '#e4c590', '#d5b077', '#e0bf88']

  return painted(256, 256, (pen, size) => {
    const cell = size / 4

    const strand = (from, to, width, step) => {
      const shade = (step + 8) % 4
      pen.beginPath()
      pen.moveTo(...from)
      pen.lineTo(...to)
      pen.strokeStyle = edges[shade]
      pen.lineWidth = width
      pen.stroke()
      pen.strokeStyle = faces[shade]
      pen.lineWidth = width * 0.55
      pen.stroke()
    }

    for (let step = 0; step <= 4; step++) {
      strand([step * cell - 6, 0], [step * cell - 6, size], 12, step)
      strand([step * cell + 6, 0], [step * cell + 6, size], 12, step + 1)
    }

    for (let step = 0; step <= 4; step++) {
      strand([0, step * cell - 6], [size, step * cell - 6], 12, step + 2)
      strand([0, step * cell + 6], [size, step * cell + 6], 12, step + 3)
    }

    for (let step = -5; step <= 4; step++) {
      strand([(step + 0.5) * cell, 0], [(step + 0.5) * cell + size, size], 8, step)
      strand([(step + 4.5) * cell, 0], [(step + 0.5) * cell, size], 8, step + 2)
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
  const greens = ['#4a7230', '#537b35', '#5d853b', '#678d41', '#729548', '#7f9c50', '#8c9f58']

  return painted(512, 512, (pen, size) => {
    pen.fillStyle = '#5c7f3a'
    pen.fillRect(0, 0, size, size)

    for (let patch = 0; patch < 160; patch++) {
      const x = next() * size
      const y = next() * size
      const reach = 10 + next() * 40
      const tint = next() < 0.5 ? '120, 140, 60' : '40, 90, 40'
      const shade = pen.createRadialGradient(0, 0, 0, 0, 0, reach)
      shade.addColorStop(0, `rgba(${tint}, ${0.15 + next() * 0.2})`)
      shade.addColorStop(1, `rgba(${tint}, 0)`)
      pen.fillStyle = shade

      for (const dx of [-size, 0, size]) {
        for (const dy of [-size, 0, size]) {
          pen.setTransform(1, 0, 0, 1, x + dx, y + dy)
          pen.fillRect(-reach, -reach, reach * 2, reach * 2)
        }
      }
    }

    pen.setTransform(1, 0, 0, 1, 0, 0)

    for (let blade = 0; blade < 26000; blade++) {
      const x = next() * size
      const y = next() * size
      const angle = next() * Math.PI
      const length = 2 + next() * 5
      pen.strokeStyle = greens[Math.floor(next() * greens.length)]
      pen.globalAlpha = 0.5 + next() * 0.5
      pen.lineWidth = 0.8 + next() * 1.2
      pen.beginPath()
      pen.moveTo(x, y)
      pen.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length)
      pen.stroke()
    }
  }, repeat)
}

export function earth(seed, repeat) {
  const next = random(seed)

  return painted(256, 256, (pen, size) => {
    const depth = pen.createLinearGradient(0, 0, 0, size)
    depth.addColorStop(0, '#3a3620')
    depth.addColorStop(0.07, '#3d3021')
    depth.addColorStop(0.3, '#4a3828')
    depth.addColorStop(1, '#3f2f22')
    pen.fillStyle = depth
    pen.fillRect(0, 0, size, size)

    for (let crumb = 0; crumb < 2200; crumb++) {
      const light = next() < 0.45
      pen.fillStyle = light ? `rgba(140, 110, 80, ${0.15 + next() * 0.25})` : `rgba(20, 12, 6, ${0.2 + next() * 0.3})`
      pen.beginPath()
      pen.ellipse(next() * size, next() * size, 0.6 + next() * 1.8, 0.5 + next() * 1.2, next() * Math.PI, 0, Math.PI * 2)
      pen.fill()
    }

    for (let pebble = 0; pebble < 22; pebble++) {
      const grey = Math.floor(120 + next() * 60)
      pen.fillStyle = `rgb(${grey}, ${grey - 12}, ${grey - 28})`
      pen.beginPath()
      pen.ellipse(next() * size, size * (0.25 + next() * 0.75), 1.5 + next() * 3, 1 + next() * 2, next() * Math.PI, 0, Math.PI * 2)
      pen.fill()
    }

    for (let root = 0; root < 90; root++) {
      let x = next() * size
      let y = size * 0.04
      pen.strokeStyle = `rgba(185, 160, 120, ${0.25 + next() * 0.35})`
      pen.lineWidth = 0.5 + next() * 0.7
      pen.beginPath()
      pen.moveTo(x, y)
      const reach = size * (0.06 + next() * next() * 0.4)
      while (y < reach) {
        x += (next() - 0.5) * 5
        y += 2 + next() * 3
        pen.lineTo(x, y)
      }
      pen.stroke()
    }

    for (let blade = 0; blade < 500; blade++) {
      const x = next() * size
      pen.strokeStyle = next() < 0.5 ? 'rgba(90, 120, 50, 0.8)' : 'rgba(70, 95, 40, 0.8)'
      pen.lineWidth = 0.6 + next() * 0.8
      pen.beginPath()
      pen.moveTo(x, size * 0.05)
      pen.lineTo(x + (next() - 0.5) * 4, 0)
      pen.stroke()
    }
  }, repeat)
}

export function blades(seed, repeat) {
  const next = random(seed)

  const texture = painted(512, 512, (pen, size) => {
    pen.fillStyle = 'rgb(24, 24, 24)'
    pen.fillRect(0, 0, size, size)
    pen.globalCompositeOperation = 'lighten'

    for (let tuft = 0; tuft < 220; tuft++) {
      const x = next() * size
      const y = next() * size
      const reach = 12 + next() * 36
      const rise = Math.floor(50 + next() * 70)
      const shade = pen.createRadialGradient(0, 0, 0, 0, 0, reach)
      shade.addColorStop(0, `rgb(${rise}, ${rise}, ${rise})`)
      shade.addColorStop(1, 'rgb(24, 24, 24)')
      pen.fillStyle = shade

      for (const dx of [-size, 0, size]) {
        for (const dy of [-size, 0, size]) {
          pen.setTransform(1, 0, 0, 1, x + dx, y + dy)
          pen.fillRect(-reach, -reach, reach * 2, reach * 2)
        }
      }
    }

    for (let blade = 0; blade < 15000; blade++) {
      const tall = Math.floor(120 + next() * 135)
      const tip = pen.createRadialGradient(0, 0, 0, 0, 0, 1)
      tip.addColorStop(0, `rgb(${tall}, ${tall}, ${tall})`)
      tip.addColorStop(1, 'rgb(24, 24, 24)')

      pen.setTransform(1, 0, 0, 1, next() * size, next() * size)
      pen.rotate(next() * Math.PI)
      pen.scale(1.6 + next() * 1.2, 4 + next() * 4)
      pen.fillStyle = tip
      pen.fillRect(-1, -1, 2, 2)
    }
  }, repeat)

  texture.colorSpace = THREE.NoColorSpace
  return texture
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

export function fiddleLeaf(seed) {
  const next = random(seed)

  return painted(512, 1024, (pen, width, height) => {
    const middle = width / 2

    const sheen = pen.createLinearGradient(0, 0, width, 0)
    sheen.addColorStop(0, '#2a4a20')
    sheen.addColorStop(0.5, '#3d672d')
    sheen.addColorStop(1, '#2a4a20')
    pen.fillStyle = sheen
    pen.fillRect(0, 0, width, height)

    for (let vein = 0; vein < 2600; vein++) {
      const x = next() * width
      const y = next() * height
      const angle = next() * Math.PI
      pen.strokeStyle = `rgba(170, 196, 120, ${0.05 + next() * 0.07})`
      pen.lineWidth = 1
      pen.beginPath()
      pen.moveTo(x, y)
      pen.lineTo(x + Math.cos(angle) * 9, y + Math.sin(angle) * 9)
      pen.stroke()
    }

    pen.lineCap = 'round'
    for (let pair = 0; pair < 8; pair++) {
      const start = height * (0.9 - pair * 0.105)
      pen.strokeStyle = 'rgba(196, 210, 136, 0.42)'
      pen.lineWidth = 5 - pair * 0.4

      for (const side of [-1, 1]) {
        pen.beginPath()
        pen.moveTo(middle, start)
        pen.bezierCurveTo(middle + side * width * 0.2, start - height * 0.03, middle + side * width * 0.4, start - height * 0.07, middle + side * width * 0.47, start - height * 0.17)
        pen.stroke()
      }
    }

    pen.fillStyle = '#b9c683'
    pen.beginPath()
    pen.moveTo(middle - 9, height)
    pen.lineTo(middle - 1.5, height * 0.03)
    pen.lineTo(middle + 1.5, height * 0.03)
    pen.lineTo(middle + 9, height)
    pen.fill()
  })
}

export function pottingMix(seed) {
  const next = random(seed)

  return painted(512, 512, (pen, size) => {
    pen.fillStyle = '#2a1f17'
    pen.fillRect(0, 0, size, size)

    for (let crumb = 0; crumb < 9000; crumb++) {
      const shade = next()
      pen.fillStyle = shade < 0.4 ? 'rgba(14, 10, 7, 0.7)' : shade < 0.8 ? 'rgba(72, 53, 38, 0.6)' : 'rgba(104, 78, 54, 0.5)'
      pen.beginPath()
      pen.ellipse(next() * size, next() * size, 1 + next() * 3.5, 1 + next() * 2.5, next() * Math.PI, 0, Math.PI * 2)
      pen.fill()
    }

    for (let bark = 0; bark < 160; bark++) {
      pen.save()
      pen.translate(next() * size, next() * size)
      pen.rotate(next() * Math.PI)
      pen.fillStyle = `rgba(${110 + next() * 30}, ${70 + next() * 20}, 42, 0.85)`
      pen.fillRect(-5 - next() * 6, -1.5, 10 + next() * 12, 2.5 + next() * 2)
      pen.restore()
    }

    for (let perlite = 0; perlite < 110; perlite++) {
      const x = next() * size
      const y = next() * size
      const reach = 1.6 + next() * 2.4
      pen.fillStyle = 'rgba(225, 222, 212, 0.95)'
      pen.beginPath()
      pen.ellipse(x, y, reach, reach * (0.7 + next() * 0.3), next() * Math.PI, 0, Math.PI * 2)
      pen.fill()
    }
  })
}

export function clay(seed, repeat) {
  const next = random(seed)

  return painted(256, 256, (pen, size) => {
    pen.fillStyle = '#b96d4b'
    pen.fillRect(0, 0, size, size)

    for (let patch = 0; patch < 90; patch++) {
      const x = next() * size
      const y = next() * size
      const reach = 12 + next() * 40
      const shade = pen.createRadialGradient(x, y, 0, x, y, reach)
      const color = next() < 0.5 ? '120, 60, 35' : '235, 190, 160'
      shade.addColorStop(0, `rgba(${color}, ${0.05 + next() * 0.07})`)
      shade.addColorStop(1, `rgba(${color}, 0)`)
      pen.fillStyle = shade
      pen.fillRect(x - reach, y - reach, reach * 2, reach * 2)
    }

    for (let speck = 0; speck < 2500; speck++) {
      pen.fillStyle = next() < 0.6 ? 'rgba(90, 45, 25, 0.25)' : 'rgba(250, 220, 190, 0.25)'
      pen.fillRect(next() * size, next() * size, 1, 1)
    }
  }, repeat)
}

export function recordFace() {
  const next = random(53)

  const texture = painted(1024, 1024, (pen, size) => {
    const middle = size / 2
    const ring = (radius, width, tone) => {
      pen.strokeStyle = tone
      pen.lineWidth = width
      pen.beginPath()
      pen.arc(middle, middle, radius, 0, Math.PI * 2)
      pen.stroke()
    }

    pen.fillStyle = '#0e0d0d'
    pen.fillRect(0, 0, size, size)

    for (let radius = middle * 0.97; radius > middle * 0.39; radius -= 1.5) ring(radius, 1, `rgba(150, 145, 140, ${0.02 + next() * 0.045})`)
    for (const gap of [0.9, 0.81, 0.74, 0.63, 0.55, 0.46]) ring(middle * gap, 3, 'rgba(40, 39, 38, 0.9)')
    ring(middle * 0.985, 4, 'rgba(40, 39, 38, 0.9)')

    pen.fillStyle = '#c9542a'
    pen.beginPath()
    pen.arc(middle, middle, middle / 3, 0, Math.PI * 2)
    pen.fill()
    ring(middle / 3 - 12, 2, 'rgba(243, 228, 204, 0.8)')

    pen.fillStyle = '#f3e4cc'
    pen.textAlign = 'center'
    pen.font = `400 ${size * 0.04}px Didot, "Bodoni 72", Georgia, serif`
    pen.letterSpacing = `${size * 0.012}px`
    pen.fillText('SADE', middle, middle - size * 0.06)
    pen.font = `400 ${size * 0.013}px Georgia, serif`
    pen.letterSpacing = `${size * 0.004}px`
    pen.fillText('SIDE ONE  ·  33⅓', middle, middle + size * 0.085)

    pen.fillStyle = '#0e0d0d'
    pen.beginPath()
    pen.arc(middle, middle, size * 0.012, 0, Math.PI * 2)
    pen.fill()
  })
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping
  return texture
}

export function sadeCover() {
  const next = random(59)

  const texture = painted(1024, 1024, (pen, size) => {
    const horizon = size * 0.66
    const sky = pen.createLinearGradient(0, 0, 0, horizon)
    sky.addColorStop(0, '#16203a')
    sky.addColorStop(0.45, '#3e2a48')
    sky.addColorStop(0.8, '#a2473f')
    sky.addColorStop(1, '#e48a46')
    pen.fillStyle = sky
    pen.fillRect(0, 0, size, horizon)

    for (let stroke = 0; stroke < 900; stroke++) {
      const y = next() * horizon
      const warmth = y / horizon
      pen.strokeStyle = next() < 0.5 ? `rgba(10, 12, 30, ${0.05 + next() * 0.08})` : `rgba(255, ${170 + warmth * 60}, ${140 - warmth * 60}, ${0.03 + warmth * 0.07})`
      pen.lineWidth = 2 + next() * 6
      const x = next() * size
      pen.beginPath()
      pen.moveTo(x, y)
      pen.quadraticCurveTo(x + 40, y + (next() - 0.5) * 6, x + 60 + next() * 140, y + (next() - 0.5) * 10)
      pen.stroke()
    }

    const sun = pen.createRadialGradient(size * 0.64, horizon, 0, size * 0.64, horizon, size * 0.42)
    sun.addColorStop(0, 'rgba(255, 170, 90, 0.55)')
    sun.addColorStop(1, 'rgba(255, 170, 90, 0)')
    pen.fillStyle = sun
    pen.fillRect(0, 0, size, horizon)

    pen.save()
    pen.beginPath()
    pen.rect(0, 0, size, horizon)
    pen.clip()
    pen.fillStyle = '#ef6a24'
    pen.beginPath()
    pen.arc(size * 0.64, horizon + size * 0.02, size * 0.14, 0, Math.PI * 2)
    pen.fill()
    pen.restore()

    const sea = pen.createLinearGradient(0, horizon, 0, size)
    sea.addColorStop(0, '#2c3150')
    sea.addColorStop(1, '#10162a')
    pen.fillStyle = sea
    pen.fillRect(0, horizon, size, size - horizon)

    for (let wave = 0; wave < 1400; wave++) {
      const depth = next()
      const y = horizon + depth * depth * (size - horizon)
      const near = Math.abs(next() - 0.5) * (0.4 + depth)
      const x = size * 0.64 + (next() < 0.5 ? -1 : 1) * near * size * 0.4
      const glint = near < 0.12 + depth * 0.1
      pen.strokeStyle = glint ? `rgba(255, ${120 + next() * 80}, 60, ${0.2 + next() * 0.35})` : `rgba(120, 140, 190, ${0.05 + next() * 0.1})`
      pen.lineWidth = 1 + depth * 3
      pen.beginPath()
      pen.moveTo(x, y)
      pen.lineTo(x + 10 + depth * 60 * next(), y)
      pen.stroke()
    }

    pen.fillStyle = '#f1e4cc'
    pen.textAlign = 'center'
    pen.font = `400 ${size * 0.15}px Didot, "Bodoni 72", Georgia, serif`
    pen.letterSpacing = `${size * 0.07}px`
    pen.fillText('SADE', size / 2 + size * 0.035, size * 0.2)

    pen.strokeStyle = 'rgba(241, 228, 204, 0.08)'
    pen.lineWidth = size * 0.012
    pen.beginPath()
    pen.arc(size / 2, size / 2, size * 0.455, 0, Math.PI * 2)
    pen.stroke()

    for (let scuff = 0; scuff < 500; scuff++) {
      const along = next() * size
      const inset = Math.pow(next(), 3) * size * 0.025
      const side = Math.floor(next() * 4)
      const [x, y] = [[along, inset], [along, size - inset], [inset, along], [size - inset, along]][side]
      pen.fillStyle = `rgba(245, 236, 220, ${0.15 + next() * 0.45})`
      pen.fillRect(x, y, side < 2 ? 3 + next() * 14 : 2, side < 2 ? 2 : 3 + next() * 14)
    }
  })
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping
  return texture
}

export function flames(seed) {
  const next = random(seed)

  const texture = painted(512, 512, (pen, width, height) => {
    const tongue = ({ x, base, reach, girth, lean, blur }, tones) => {
      const fade = pen.createLinearGradient(0, base, 0, base - reach)
      for (const [stop, tone] of tones) fade.addColorStop(stop, tone)

      pen.filter = `blur(${blur}px)`
      pen.fillStyle = fade
      pen.beginPath()
      pen.moveTo(x - girth, base)
      pen.bezierCurveTo(x - girth * 1.3 - lean * 0.3, base - reach * 0.35, x + lean * 0.4 - girth * 0.4, base - reach * 0.7, x + lean, base - reach)
      pen.bezierCurveTo(x + lean * 0.5 + girth * 0.2, base - reach * 0.6, x + girth * 1.3 - lean * 0.3, base - reach * 0.35, x + girth, base)
      pen.closePath()
      pen.fill()
    }

    const flame = (spread, reach, girth, blur) => {
      const x = width * (0.5 + (next() - 0.5) * spread)
      const middle = 1 - Math.abs(x / width - 0.5) * 1.6
      return {
        x,
        base: height * (0.82 + next() * 0.06),
        reach: height * reach * (0.55 + middle * 0.45) * (0.75 + next() * 0.5),
        girth: width * girth * (0.7 + next() * 0.6),
        lean: (next() - 0.5) * width * 0.3,
        blur,
      }
    }

    pen.fillStyle = '#000'
    pen.fillRect(0, 0, width, height)
    pen.globalCompositeOperation = 'lighter'

    for (let body = 0; body < 5; body++) {
      tongue(flame(0.6, 0.6, 0.13, 16), [
        [0, 'rgba(255, 100, 20, 0)'],
        [0.12, 'rgba(255, 75, 10, 0.3)'],
        [0.4, 'rgba(255, 100, 20, 0.28)'],
        [1, 'rgba(230, 60, 10, 0)'],
      ])
    }

    for (let lick = 0; lick < 8; lick++) {
      const shape = flame(0.7, 0.8, 0.06, 6)
      tongue(shape, [
        [0, 'rgba(200, 50, 10, 0)'],
        [0.12, 'rgba(255, 100, 20, 0.32)'],
        [0.3, 'rgba(255, 135, 35, 0.4)'],
        [0.7, 'rgba(250, 85, 15, 0.25)'],
        [1, 'rgba(220, 60, 10, 0)'],
      ])
      tongue({ ...shape, reach: shape.reach * 0.55, girth: shape.girth * 0.5, lean: shape.lean * 0.5, blur: 4 }, [
        [0, 'rgba(255, 120, 30, 0)'],
        [0.2, 'rgba(255, 180, 105, 0.45)'],
        [0.6, 'rgba(255, 145, 50, 0.3)'],
        [1, 'rgba(255, 150, 50, 0)'],
      ])
    }

    for (let wisp = 0; wisp < 5; wisp++) {
      const shape = flame(0.5, 0.18, 0.016, 4)
      tongue({ ...shape, base: shape.base - height * (0.4 + next() * 0.25) }, [
        [0, 'rgba(255, 120, 30, 0)'],
        [0.4, 'rgba(255, 130, 35, 0.4)'],
        [1, 'rgba(230, 70, 15, 0)'],
      ])
    }
  })
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping
  return texture
}

export function embers(seed) {
  const next = random(seed)

  return painted(256, 256, (pen, size) => {
    pen.fillStyle = '#000'
    pen.fillRect(0, 0, size, size)

    for (let coal = 0; coal < 420; coal++) {
      const x = next() * size
      const y = next() * size
      const reach = 2 + next() * 7
      const heat = next()
      const glow = pen.createRadialGradient(x, y, 0, x, y, reach)
      glow.addColorStop(0, `rgba(255, ${70 + heat * 110}, ${10 + heat * 40}, ${0.25 + heat * 0.6})`)
      glow.addColorStop(1, 'rgba(140, 25, 0, 0)')
      pen.fillStyle = glow
      pen.fillRect(x - reach, y - reach, reach * 2, reach * 2)
    }

    for (let ash = 0; ash < 900; ash++) {
      pen.fillStyle = `rgba(0, 0, 0, ${0.4 + next() * 0.5})`
      pen.beginPath()
      pen.ellipse(next() * size, next() * size, 1 + next() * 4, 1 + next() * 2.5, next() * Math.PI, 0, Math.PI * 2)
      pen.fill()
    }
  })
}

export function endGrain() {
  const next = random(61)

  const texture = painted(256, 256, (pen, size) => {
    const middle = size / 2

    pen.fillStyle = '#5b4a3c'
    pen.fillRect(0, 0, size, size)

    pen.fillStyle = '#d9bb90'
    pen.beginPath()
    pen.arc(middle, middle, middle * 0.9, 0, Math.PI * 2)
    pen.fill()

    for (let radius = 4; radius < middle * 0.9; radius += 3 + next() * 4) {
      pen.strokeStyle = `rgba(150, 105, 60, ${0.15 + next() * 0.2})`
      pen.lineWidth = 0.8 + next()
      pen.beginPath()
      pen.arc(middle + (next() - 0.5) * 2, middle + (next() - 0.5) * 2, radius, 0, Math.PI * 2)
      pen.stroke()
    }

    for (let check = 0; check < 5; check++) {
      const angle = next() * Math.PI * 2
      const from = middle * (0.1 + next() * 0.3)
      pen.strokeStyle = 'rgba(70, 45, 25, 0.5)'
      pen.lineWidth = 1.2
      pen.beginPath()
      pen.moveTo(middle + Math.cos(angle) * from, middle + Math.sin(angle) * from)
      pen.lineTo(middle + Math.cos(angle) * middle * 0.9, middle + Math.sin(angle) * middle * 0.9)
      pen.stroke()
    }
  }, [6.25, 6.25])
  texture.offset.set(0.5, 0.5)
  return texture
}

export function vermiculite(seed) {
  const next = random(seed)

  return painted(768, 256, (pen, width, height) => {
    pen.fillStyle = '#4a4039'
    pen.fillRect(0, 0, width, height)

    for (let grit = 0; grit < 14000; grit++) {
      pen.fillStyle = next() < 0.5 ? 'rgba(20, 15, 12, 0.35)' : 'rgba(150, 130, 110, 0.18)'
      pen.fillRect(next() * width, next() * height, 1 + next() * 2, 1 + next() * 2)
    }

    const soot = pen.createLinearGradient(0, 0, 0, height)
    soot.addColorStop(0, 'rgba(8, 6, 5, 0.85)')
    soot.addColorStop(0.55, 'rgba(8, 6, 5, 0.35)')
    soot.addColorStop(1, 'rgba(8, 6, 5, 0.1)')
    pen.fillStyle = soot
    pen.fillRect(0, 0, width, height)

    pen.fillStyle = 'rgba(0, 0, 0, 0.6)'
    for (let seam = 0; seam <= 6; seam++) pen.fillRect((seam / 6) * width - 1.5, 0, 3, height)
    pen.fillRect(0, height * 0.48, width, 2)
  })
}

export function ceramicPrint() {
  const texture = painted(256, 320, (pen, width, height) => {
    const border = 20

    pen.fillStyle = '#0b0a09'
    pen.fillRect(0, 0, width, height)

    pen.globalCompositeOperation = 'destination-out'
    pen.beginPath()
    pen.roundRect(border, border, width - border * 2, height - border * 2, 10)
    pen.fill()

    pen.globalCompositeOperation = 'source-over'
    pen.fillStyle = 'rgba(34, 24, 18, 0.3)'
    pen.fill()
  })
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping
  return texture
}
