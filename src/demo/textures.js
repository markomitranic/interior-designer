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

const loader = new THREE.TextureLoader()

export async function photo(file, metres = 1) {
  const texture = await loader.loadAsync(new URL(`./assets/${file}`, import.meta.url).href)
  texture.colorSpace = file.includes('-normal') || file.includes('-surface') ? THREE.NoColorSpace : THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.anisotropy = 8
  texture.repeat.setScalar(1 / metres)
  return texture
}

export async function artwork(file) {
  const texture = await photo(file)
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping
  return texture
}

export async function surface(name, metres) {
  const [map, normalMap, roughnessMap] = await Promise.all([
    photo(`${name}-colour.webp`, metres),
    photo(`${name}-normal.webp`, metres),
    photo(`${name}-surface.webp`, metres),
  ])

  return { map, normalMap, roughnessMap, aoMap: roughnessMap }
}

const TITLES = [
  ['Moby-Dick', 'Herman Melville'], ['Middlemarch', 'George Eliot'], ['The Waves', 'Virginia Woolf'], ['Ulysses', 'James Joyce'],
  ['Hunger', 'Knut Hamsun'], ['Pelle the Conqueror', 'Martin Andersen Nexø'], ['Fear and Trembling', 'Søren Kierkegaard'], ['The Trial', 'Franz Kafka'],
  ['Anna Karenina', 'Leo Tolstoy'], ['Stoner', 'John Williams'], ['The Leopard', 'Giuseppe di Lampedusa'], ['Out of Africa', 'Karen Blixen'],
  ['Danish Modern', 'Andrew Hollingsworth'], ['Towards a New Architecture', 'Le Corbusier'], ['A Pattern Language', 'Christopher Alexander'], ['In Praise of Shadows', 'Jun’ichirō Tanizaki'],
  ['The Remains of the Day', 'Kazuo Ishiguro'], ['Pnin', 'Vladimir Nabokov'], ['The Copenhagen Trilogy', 'Tove Ditlevsen'], ['Kristin Lavransdatter', 'Sigrid Undset'],
  ['Jerusalem', 'Selma Lagerlöf'], ['The Magic Mountain', 'Thomas Mann'], ['Swann’s Way', 'Marcel Proust'], ['Mrs Dalloway', 'Virginia Woolf'],
  ['Silk', 'Alessandro Baricco'], ['Norwegian Wood', 'Haruki Murakami'], ['The Hobbit', 'J. R. R. Tolkien'], ['Dune', 'Frank Herbert'],
  ['A Little Life', 'Hanya Yanagihara'], ['The Road', 'Cormac McCarthy'], ['Beloved', 'Toni Morrison'], ['Lolita', 'Vladimir Nabokov'],
  ['The Plague', 'Albert Camus'], ['Siddhartha', 'Hermann Hesse'], ['Steppenwolf', 'Hermann Hesse'], ['Ways of Seeing', 'John Berger'],
  ['Atlas of Remote Islands', 'Judith Schalansky'], ['Wolf Hall', 'Hilary Mantel'], ['The Summer Book', 'Tove Jansson'], ['Salt', 'Mark Kurlansky'],
  ['Kitchen', 'Banana Yoshimoto'], ['Kinfolk Home', 'Nathan Williams'], ['Alvar Aalto', 'Göran Schildt'], ['Finn Juhl', 'Per H. Hansen'],
  ['Arne Jacobsen', 'Carsten Thau'], ['Poul Kjærholm', 'Michael Sheridan'], ['Hans J. Wegner', 'Christian Holmsted Olesen'], ['Vilhelm Hammershøi', 'Felix Krämer'],
]

const BINDINGS = [
  { cloth: '#2f3b4f', ink: '#d8c48a' }, { cloth: '#6b2f2a', ink: '#e2cf9a' }, { cloth: '#3f5a46', ink: '#e8dcc0' }, { cloth: '#e9e2d2', ink: '#2a2826' },
  { cloth: '#c9b48c', ink: '#3a2f25' }, { cloth: '#1f1f22', ink: '#d9c08a' }, { cloth: '#8a6a4b', ink: '#f1e6cf' }, { cloth: '#d55c2b', ink: '#f6efe4' },
  { cloth: '#f2efe6', ink: '#b5402c' }, { cloth: '#7d8c95', ink: '#1d2328' }, { cloth: '#a8463a', ink: '#efe4cc' }, { cloth: '#e3d3b0', ink: '#41392e' },
  { cloth: '#5a6b5a', ink: '#efe8d6' }, { cloth: '#26364a', ink: '#f2ede2' }, { cloth: '#b99a5b', ink: '#1f1c18' }, { cloth: '#ece4d4', ink: '#225a73' },
]

export const SPINES = TITLES.length

export function spines(seed) {
  const next = random(seed)
  const column = 48

  return painted(column * SPINES, 1024, (pen, width, height) => {
    TITLES.forEach(([title, author], index) => {
      const left = index * column
      const { cloth, ink } = BINDINGS[Math.floor(next() * BINDINGS.length)]
      const hardback = next() < 0.6

      pen.fillStyle = cloth
      pen.fillRect(left, 0, column, height)

      const wear = pen.createLinearGradient(left, 0, left + column, 0)
      wear.addColorStop(0, 'rgba(0, 0, 0, 0.22)')
      wear.addColorStop(0.18, 'rgba(255, 255, 255, 0.05)')
      wear.addColorStop(0.5, 'rgba(255, 255, 255, 0.09)')
      wear.addColorStop(0.82, 'rgba(255, 255, 255, 0.03)')
      wear.addColorStop(1, 'rgba(0, 0, 0, 0.25)')
      pen.fillStyle = wear
      pen.fillRect(left, 0, column, height)

      for (let speck = 0; speck < 140; speck++) {
        pen.fillStyle = `rgba(${next() < 0.5 ? '0, 0, 0' : '255, 255, 255'}, ${0.03 + next() * 0.05})`
        pen.fillRect(left + next() * column, next() * height, 1 + next() * 2, 1 + next() * 3)
      }

      pen.fillStyle = ink
      if (hardback) {
        for (const y of [38, 46, height - 46, height - 38]) pen.fillRect(left + 3, y, column - 6, 2)
      } else {
        pen.fillRect(left, height - 120, column, 4)
      }

      pen.save()
      pen.translate(left + column / 2, 90)
      pen.rotate(Math.PI / 2)
      pen.textBaseline = 'middle'
      pen.fillStyle = ink
      pen.font = `${hardback ? '600' : '700'} 21px ${hardback ? 'Georgia, serif' : 'Helvetica, Arial, sans-serif'}`
      pen.fillText(hardback ? title.toUpperCase() : title, 0, -5, 560)
      pen.font = `400 14px ${hardback ? 'Georgia, serif' : 'Helvetica, Arial, sans-serif'}`
      pen.globalAlpha = 0.85
      pen.fillText(author, 0, 14, 560)
      pen.restore()

      pen.fillStyle = ink
      pen.globalAlpha = 0.8
      pen.beginPath()
      pen.arc(left + column / 2, height - 70, 8, 0, Math.PI * 2)
      pen.fill()
      pen.globalAlpha = 1
    })
  })
}

export function pageEdges(seed) {
  const next = random(seed)

  return painted(512, 64, (pen, width, height) => {
    pen.fillStyle = '#efe7d6'
    pen.fillRect(0, 0, width, height)

    for (let y = 0; y < height; y += 1) {
      pen.fillStyle = `rgba(120, 100, 70, ${next() * 0.14})`
      pen.fillRect(0, y, width, 1)
    }

    const age = pen.createLinearGradient(0, 0, 0, height)
    age.addColorStop(0, 'rgba(160, 130, 80, 0.18)')
    age.addColorStop(0.2, 'rgba(160, 130, 80, 0)')
    age.addColorStop(0.8, 'rgba(160, 130, 80, 0)')
    age.addColorStop(1, 'rgba(160, 130, 80, 0.18)')
    pen.fillStyle = age
    pen.fillRect(0, 0, width, height)
  })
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

function normalsFrom(relief, size, strength, repeat) {
  const normalMap = painted(size, size, pen => {
    const image = pen.createImageData(size, size)
    const at = (x, y) => relief[((y + size) % size) * size + (x + size) % size]

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const slopeX = (at(x - 1, y) - at(x + 1, y)) * strength
        const slopeY = (at(x, y + 1) - at(x, y - 1)) * strength
        const length = Math.hypot(slopeX, slopeY, 1)
        const index = (y * size + x) * 4
        image.data[index] = (slopeX / length * 0.5 + 0.5) * 255
        image.data[index + 1] = (slopeY / length * 0.5 + 0.5) * 255
        image.data[index + 2] = (1 / length * 0.5 + 0.5) * 255
        image.data[index + 3] = 255
      }
    }

    pen.putImageData(image, 0, 0)
  }, repeat)

  normalMap.colorSpace = THREE.NoColorSpace
  return normalMap
}

export function yellowBricks(seed) {
  const next = random(seed)
  const size = 1024
  const courses = 16
  const perRow = 4
  const course = size / courses
  const length = size / perRow
  const joint = 10
  const relief = new Float32Array(size * size)
  const repeat = [1 / 0.952, 1 / 1.024]

  const map = painted(size, size, pen => {
    pen.fillStyle = '#b8b2a5'
    pen.fillRect(0, 0, size, size)

    for (let speck = 0; speck < 9000; speck++) {
      pen.fillStyle = next() < 0.5 ? 'rgba(90, 84, 74, 0.25)' : 'rgba(235, 230, 220, 0.3)'
      pen.fillRect(next() * size, next() * size, 1.5, 1.5)
    }

    for (let row = 0; row < courses; row++) {
      const shift = row % 2 ? length / 2 : 0

      for (let column = -1; column < perRow; column++) {
        const left = column * length + shift + joint / 2
        const top = row * course + joint / 2
        const wide = length - joint
        const tall = course - joint
        const fired = next()
        const light = 66 + (next() - 0.5) * 8 - (fired > 0.93 ? 9 : 0)
        const hue = 41 + (next() - 0.5) * 6
        const saturation = 38 + (next() - 0.5) * 10

        for (const offset of [0, size]) {
          pen.fillStyle = `hsl(${hue}, ${saturation}%, ${light}%)`
          pen.fillRect(left + offset - size * (left + wide > size ? 1 : 0), top, wide, tall)
        }

        for (let speck = 0; speck < 90; speck++) {
          const x = (left + next() * wide + size) % size
          const y = top + next() * tall
          pen.fillStyle = next() < 0.6 ? `hsla(${hue - 8}, 35%, ${light - 18}%, 0.35)` : `hsla(${hue + 4}, 45%, ${light + 10}%, 0.35)`
          pen.fillRect(x, y, 1 + next() * 2, 1 + next() * 2)
        }

        for (let y = Math.floor(top); y < top + tall; y++) {
          for (let x = Math.floor(left); x < left + wide; x++) {
            const edge = Math.min(x - left, left + wide - x, y - top, top + tall - y)
            relief[y * size + (x + size) % size] = Math.min(1, 0.35 + edge / 4) + (next() - 0.5) * 0.04
          }
        }
      }
    }
  }, repeat)

  return { map, normalMap: normalsFrom(relief, size, 1.6, repeat) }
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

const mask = texture => {
  texture.colorSpace = THREE.NoColorSpace
  return texture
}

function sprays(seed, pen, size, colour) {
  const next = random(seed)
  const middle = size / 2

  for (let twig = 0; twig < 40; twig++) {
    const turn = (twig / 40) * Math.PI * 2 + next() * 0.4
    const reach = middle * (0.5 + next() * 0.46)

    for (let leaf = 0; leaf < 40; leaf++) {
      const along = Math.sqrt(next()) * reach
      const aside = (next() - 0.5) * size * 0.15
      const x = middle + Math.cos(turn) * along - Math.sin(turn) * aside
      const y = middle + Math.sin(turn) * along + Math.cos(turn) * aside
      pen.fillStyle = colour(next())
      pen.beginPath()
      pen.ellipse(x, y, size * (0.013 + next() * 0.009), size * (0.007 + next() * 0.005), turn + (next() - 0.5) * 2, 0, Math.PI * 2)
      pen.fill()
    }
  }
}

const leafLight = light => {
  const shade = Math.round(120 + light * 115)
  return `rgb(${Math.round(shade * 0.97)}, ${shade}, ${Math.round(shade * 0.86)})`
}

export function leafCluster(seed) {
  return painted(512, 512, (pen, size) => {
    pen.fillStyle = 'rgb(150, 160, 135)'
    pen.fillRect(0, 0, size, size)
    sprays(seed, pen, size, leafLight)
  })
}

export function leafShape(seed) {
  return mask(painted(512, 512, (pen, size) => {
    pen.fillStyle = '#000'
    pen.fillRect(0, 0, size, size)
    sprays(seed, pen, size, () => '#fff')
  }))
}

function needles(seed, pen, width, height, colour, wood) {
  const next = random(seed)
  const middle = height / 2
  pen.lineCap = 'round'

  for (let twig = 0; twig < 60; twig++) {
    const along = 4 + next() * (width - 50)
    const spread = (1 - along / width) * middle * 0.95 + 8
    const side = next() < 0.5 ? -1 : 1
    const tip = [along + 20 + next() * 44, middle + side * spread * (0.4 + next() * 0.6)]

    for (let needle = 0; needle < 40; needle++) {
      const share = next()
      const at = [along + (tip[0] - along) * share, middle + (tip[1] - middle) * share]
      pen.strokeStyle = colour(next())
      pen.lineWidth = 3
      pen.beginPath()
      pen.moveTo(...at)
      pen.lineTo(at[0] + 5 + next() * 9, at[1] + (next() - 0.5) * 16)
      pen.stroke()
    }
  }

  pen.strokeStyle = wood
  pen.lineWidth = 5
  pen.beginPath()
  pen.moveTo(0, middle)
  pen.lineTo(width - 12, middle)
  pen.stroke()
}

export function bough(seed) {
  return painted(512, 256, (pen, width, height) => {
    pen.fillStyle = 'rgb(130, 142, 122)'
    pen.fillRect(0, 0, width, height)
    needles(seed, pen, width, height, leafLight, '#6b6054')
  })
}

export function boughShape(seed) {
  return mask(painted(512, 256, (pen, width, height) => {
    pen.fillStyle = '#000'
    pen.fillRect(0, 0, width, height)
    needles(seed, pen, width, height, () => '#fff', '#fff')
  }))
}

function skyline(seed, pen, width, height, colour) {
  const next = random(seed)

  for (let row = 0; row < 3; row++) {
    for (let tree = 0; tree < 46; tree++) {
      const x = next() * width
      const tall = height * (0.42 + next() * 0.5) * (1 - row * 0.2)
      const wide = tall * (0.34 + next() * 0.22)
      const middle = height - tall * 0.58

      for (let leaf = 0; leaf < 760; leaf++) {
        const turn = next() * Math.PI * 2
        const reach = Math.sqrt(next())
        const dx = Math.cos(turn) * reach * wide * (1 + 0.16 * Math.sin(turn * 5 + tree))
        const dy = Math.sin(turn) * reach * tall * 0.56
        const lit = 0.5 - dy / tall * 0.75 + (next() - 0.5) * 0.35 - (2 - row) * 0.08
        pen.fillStyle = colour(Math.min(1, Math.max(0, lit)))
        const radius = 2 + next() * 3

        for (const wrap of [-width, 0, width]) {
          pen.beginPath()
          pen.ellipse(x + dx + wrap, middle + dy, radius, radius * 0.7, turn, 0, Math.PI * 2)
          pen.fill()
        }
      }
    }
  }
}

export function treeline(seed) {
  const map = painted(2048, 256, (pen, width, height) => {
    pen.fillStyle = 'rgb(105, 112, 95)'
    pen.fillRect(0, 0, width, height)
    skyline(seed, pen, width, height, light => leafLight(light * 1.1 - 0.45))
  })

  const shape = mask(painted(2048, 256, (pen, width, height) => {
    pen.fillStyle = '#000'
    pen.fillRect(0, 0, width, height)
    skyline(seed, pen, width, height, () => '#fff')
    pen.fillStyle = '#fff'
    pen.fillRect(0, height * 0.82, width, height)
  }))

  map.wrapT = shape.wrapT = THREE.ClampToEdgeWrapping
  return [map, shape]
}

export function veil(clearing) {
  const texture = mask(painted(4, 1024, (pen, width, height) => {
    const fade = pen.createLinearGradient(0, height, 0, 0)
    fade.addColorStop(0, '#000')
    fade.addColorStop(clearing, '#fff')
    fade.addColorStop(0.3, '#d8d8d8')
    fade.addColorStop(0.6, '#505050')
    fade.addColorStop(1, '#000')
    pen.fillStyle = fade
    pen.fillRect(0, 0, width, height)
  }))
  texture.wrapT = THREE.ClampToEdgeWrapping
  return texture
}

export function softSpot() {
  return mask(painted(128, 128, (pen, size) => {
    const fade = pen.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
    fade.addColorStop(0, '#fff')
    fade.addColorStop(0.45, '#b0b0b0')
    fade.addColorStop(0.75, '#404040')
    fade.addColorStop(1, '#000')
    pen.fillStyle = fade
    pen.fillRect(0, 0, size, size)
  }))
}

export function roofTiles() {
  return painted(128, 128, (pen, size) => {
    pen.fillStyle = '#e8e8e8'
    pen.fillRect(0, 0, size, size)
    for (let row = 0; row < 4; row++) {
      for (let tile = 0; tile < 4; tile++) {
        const shade = 205 + ((row * 7 + tile * 5) % 6) * 8
        const fall = pen.createLinearGradient(row * 32, 0, row * 32 + 32, 0)
        fall.addColorStop(0, `rgb(${shade - 60}, ${shade - 60}, ${shade - 60})`)
        fall.addColorStop(0.25, `rgb(${shade}, ${shade}, ${shade})`)
        fall.addColorStop(1, `rgb(${shade - 20}, ${shade - 20}, ${shade - 20})`)
        pen.fillStyle = fall
        pen.fillRect(row * 32, tile * 32, 32, 30)
      }
    }
  }, [1, 1])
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

export function barkMulch(seed, repeat) {
  const next = random(seed)

  return painted(512, 512, (pen, size) => {
    pen.fillStyle = '#271d16'
    pen.fillRect(0, 0, size, size)

    for (let chip = 0; chip < 2400; chip++) {
      const x = next() * size
      const y = next() * size
      const turn = next() * Math.PI
      const [length, width] = [8 + next() * 18, 4 + next() * 5]
      const tone = 38 + next() * 62
      pen.fillStyle = `rgb(${tone + 26}, ${tone * 0.72 + 6}, ${tone * 0.46})`

      for (const dx of [-size, 0, size]) {
        for (const dy of [-size, 0, size]) {
          pen.setTransform(Math.cos(turn), Math.sin(turn), -Math.sin(turn), Math.cos(turn), x + dx, y + dy)
          pen.fillRect(-length / 2, -width / 2, length, width)
        }
      }
    }

    pen.setTransform(1, 0, 0, 1, 0, 0)
  }, repeat)
}
