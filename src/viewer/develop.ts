import { DataUtils } from 'three'
import { surroundingStops } from './dodge'
import type { Veil } from './veil'

export type Negative = { pixels: Uint16Array, colors?: Uint16Array, width: number, height: number }

export type Look = { veil?: Veil, veilLight?: number, brightness?: number }

const MIDDLE_GREY = 0.18
const WHITE_BALANCE = 0.7
const WHITE_STOP = 3
const HOLD_BACK = 0.75
const LIFT = 0.05
const CONTRAST = 1.55
const COLOR = 1.25
const DARKEST = -12.47393
const LATITUDE = 16.5

const light = Float32Array.from({ length: 65536 }, (_, half) => {
  const value = DataUtils.fromHalfFloat(half)
  return Number.isFinite(value) ? Math.max(value, 0) : 0
})

const luminance = (red: number, green: number, blue: number) => 0.2126 * red + 0.7152 * green + 0.0722 * blue

const curve = Float32Array.from({ length: 4096 }, (_, step) => {
  const x = step / 4095
  const contrast = ((((15.5 * x - 40.14) * x + 31.96) * x - 6.868) * x + 0.4298) * x * x + 0.1191 * x - 0.00232
  return Math.max(contrast, 0) ** CONTRAST
})

const film = (value: number) => curve[Math.round(Math.min(1, Math.max(0, (Math.log2(Math.max(value, 1e-10)) - DARKEST) / LATITUDE)) * 4095)]

const encoded = Uint8ClampedArray.from({ length: 4096 }, (_, step) => {
  const value = step / 4095
  return Math.round(255 * (value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055))
})

const encode = (value: number) => encoded[Math.round(Math.min(1, Math.max(0, value)) * 4095)]

function combine({ pixels, width, height }: Negative, veil?: Veil, veilLight = 1) {
  const picture = new Float32Array(width * height * 3)

  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      const from = (row * width + column) * 4
      const to = (row * width + column) * 3
      const over = ((height - 1 - row) * width + column) * 4
      const clear = veil ? 1 - light[veil.pixels[over + 3]] : 1
      for (let channel = 0; channel < 3; channel++) {
        picture[to + channel] = light[pixels[from + channel]] * clear + (veil ? light[veil.pixels[over + channel]] * veilLight : 0)
      }
    }
  }

  return picture
}

function meter(picture: Float32Array, colors?: Uint16Array) {
  const sum = [0, 0, 0]
  let count = 0

  for (let spot = 0; spot < picture.length / 3; spot += 7) {
    const own = colors ? [light[colors[spot * 4]], light[colors[spot * 4 + 1]], light[colors[spot * 4 + 2]]] : [MIDDLE_GREY, MIDDLE_GREY, MIDDLE_GREY]
    if (luminance(own[0], own[1], own[2]) < 0.03) continue
    for (let channel = 0; channel < 3; channel++) sum[channel] += Math.log(Math.max(picture[spot * 3 + channel], 1e-5) / Math.max(own[channel], 0.02))
    count++
  }

  const [red, green, blue] = sum.map(total => Math.exp(total / Math.max(count, 1)))
  return { red, green, blue }
}

function settings(picture: Float32Array, colors?: Uint16Array) {
  const { red, green, blue } = meter(picture, colors)
  const level = luminance(red, green, blue)
  const balance = colors ? WHITE_BALANCE : 0
  return [red, green, blue].map(channel => (level / channel) ** balance / level)
}

export function develop(negative: Negative, { veil, veilLight, brightness = 1 }: Look = {}) {
  const { width, height } = negative
  const picture = combine(negative, veil, veilLight)
  const [exposeRed, exposeGreen, exposeBlue] = settings(picture, negative.colors).map(gain => gain * brightness)
  const print = new ImageData(width, height)
  const stops = new Float32Array(width * height)
  for (let spot = 0; spot < stops.length; spot++) stops[spot] = Math.log2(Math.max(luminance(picture[spot * 3] * exposeRed, picture[spot * 3 + 1] * exposeGreen, picture[spot * 3 + 2] * exposeBlue), 1e-4) / MIDDLE_GREY)
  const around = surroundingStops(stops, width, height)

  for (let from = 0, to = 0; from < picture.length; from += 3, to += 4) {
    const stop = around[from / 3]
    const dodge = 2 ** (stop > 0 ? Math.min(0, WHITE_STOP - stop) * HOLD_BACK : -stop * LIFT)
    const red = picture[from] * exposeRed * dodge
    const green = picture[from + 1] * exposeGreen * dodge
    const blue = picture[from + 2] * exposeBlue * dodge

    const r = film(0.842479 * red + 0.0784336 * green + 0.0792237 * blue)
    const g = film(0.0423303 * red + 0.878469 * green + 0.0791661 * blue)
    const b = film(0.0423745 * red + 0.0784336 * green + 0.879142 * blue)

    const grey = luminance(r, g, b)
    const [vr, vg, vb] = [grey + (r - grey) * COLOR, grey + (g - grey) * COLOR, grey + (b - grey) * COLOR]

    print.data[to] = encode(Math.max(0, 1.19688 * vr - 0.0980209 * vg - 0.0990297 * vb) ** 2.2)
    print.data[to + 1] = encode(Math.max(0, -0.0528969 * vr + 1.1519 * vg - 0.0989612 * vb) ** 2.2)
    print.data[to + 2] = encode(Math.max(0, -0.0529716 * vr - 0.0980435 * vg + 1.15107 * vb) ** 2.2)
    print.data[to + 3] = 255
  }

  return print
}
