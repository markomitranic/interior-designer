import { DataUtils } from 'three'
import { surroundingStops } from './dodge'
import type { Veil } from './veil'

export type Negative = { pixels: Uint16Array, width: number, height: number }

export type Look = { veil?: Veil, veilLight?: number }

type Color = [number, number, number]

const MIDDLE_GREY = 0.18
const HOLD_FROM = 1.5
const HOLD_BACK = 0.6
const WHITE_BALANCE = 0.5
const EXPOSURES = 24
const SAMPLES = 20_000
const SHOULDER = 0.76
const FADE_TO_WHITE = 0.15

const light = Float32Array.from({ length: 65536 }, (_, half) => {
  const value = DataUtils.fromHalfFloat(half)
  return Number.isFinite(value) ? Math.max(value, 0) : 0
})

const luminance = (red: number, green: number, blue: number) => 0.2126 * red + 0.7152 * green + 0.0722 * blue

const encoded = (value: number) => value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055

const decoded = Float32Array.from({ length: 256 }, (_, step) => {
  const value = step / 255
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
})

const printed = Uint8ClampedArray.from({ length: 4096 }, (_, step) => Math.round(255 * encoded(step / 4095)))

const onPaper = (value: number) => Math.min(1, Math.max(0, value))

function tone(red: number, green: number, blue: number): Color {
  const darkest = Math.min(red, green, blue)
  const offset = darkest < 0.08 ? darkest - 6.25 * darkest * darkest : 0.04
  const color: Color = [red - offset, green - offset, blue - offset]
  const peak = Math.max(...color)
  if (peak < SHOULDER) return color

  const room = 1 - SHOULDER
  const held = 1 - room * room / (peak + room - SHOULDER)
  const white = 1 - 1 / (FADE_TO_WHITE * (peak - held) + 1)
  return color.map(channel => channel * held / peak * (1 - white) + held * white) as Color
}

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

function average(spots: number, colorAt: (spot: number) => Color) {
  const step = Math.max(1, Math.floor(spots / SAMPLES))
  const sum = [0, 0, 0, 0]
  let count = 0

  for (let spot = 0; spot < spots; spot += step, count++) {
    const [red, green, blue] = colorAt(spot).map(onPaper)
    sum[0] += red
    sum[1] += green
    sum[2] += blue
    sum[3] += encoded(luminance(red, green, blue))
  }

  const [red, green, blue] = sum.map(total => total / count + 1e-6)
  return { warmth: red / blue, greenness: green / Math.sqrt(red * blue), brightness: sum[3] / count }
}

function exposureFor(picture: Float32Array, normal: ImageData): Color {
  const wanted = average(normal.width * normal.height, spot => [decoded[normal.data[spot * 4]], decoded[normal.data[spot * 4 + 1]], decoded[normal.data[spot * 4 + 2]]])
  const gain: Color = [1, 1, 1]
  const taken = (exposure: number) => average(picture.length / 3, spot => tone(picture[spot * 3] * gain[0] * exposure, picture[spot * 3 + 1] * gain[1] * exposure, picture[spot * 3 + 2] * gain[2] * exposure))

  function matched() {
    let [low, high] = [-12, 16]
    for (let step = 0; step < EXPOSURES; step++) {
      const middle = (low + high) / 2
      if (taken(2 ** middle).brightness < wanted.brightness) low = middle
      else high = middle
    }
    return 2 ** ((low + high) / 2)
  }

  const cast = taken(matched())
  const cooler = Math.max(1, cast.warmth / wanted.warmth) ** (WHITE_BALANCE / 2)
  gain[0] = 1 / cooler
  gain[1] = Math.max(1, cast.greenness / wanted.greenness) ** -WHITE_BALANCE
  gain[2] = cooler
  const exposure = matched()
  return [gain[0] * exposure, gain[1] * exposure, gain[2] * exposure]
}

export function develop(negative: Negative, normal: ImageData, { veil, veilLight }: Look = {}) {
  const { width, height } = negative
  const picture = combine(negative, veil, veilLight)
  const [exposeRed, exposeGreen, exposeBlue] = exposureFor(picture, normal)
  const print = new ImageData(width, height)
  const stops = new Float32Array(width * height)
  for (let spot = 0; spot < stops.length; spot++) stops[spot] = Math.log2(Math.max(luminance(picture[spot * 3] * exposeRed, picture[spot * 3 + 1] * exposeGreen, picture[spot * 3 + 2] * exposeBlue), 1e-4) / MIDDLE_GREY)
  const around = surroundingStops(stops, width, height)

  for (let from = 0, to = 0; from < picture.length; from += 3, to += 4) {
    const hold = 2 ** (-Math.max(0, around[from / 3] - HOLD_FROM) * HOLD_BACK)
    const [red, green, blue] = tone(picture[from] * exposeRed * hold, picture[from + 1] * exposeGreen * hold, picture[from + 2] * exposeBlue * hold)
    print.data[to] = printed[Math.round(onPaper(red) * 4095)]
    print.data[to + 1] = printed[Math.round(onPaper(green) * 4095)]
    print.data[to + 2] = printed[Math.round(onPaper(blue) * 4095)]
    print.data[to + 3] = 255
  }

  return print
}
