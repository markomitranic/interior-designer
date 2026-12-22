const CELL = 24
const STOPS_PER_BIN = 0.75
const DARKEST_STOP = -14
const BINS = 40
const MARGIN = 2

const blurred = (sums: Float32Array, step: number) => {
  const out = new Float32Array(sums.length)
  for (let index = 0; index < sums.length; index++) out[index] = ((sums[index - step] || 0) + 2 * sums[index] + (sums[index + step] || 0)) / 4
  return out
}

export function surroundingStops(stops: Float32Array, width: number, height: number) {
  const across = Math.ceil(width / CELL) + MARGIN * 2
  const down = Math.ceil(height / CELL) + MARGIN * 2
  const steps = [1, BINS, BINS * across]
  let sums: Float32Array = new Float32Array(across * down * BINS)
  let weights: Float32Array = new Float32Array(across * down * BINS)

  const binOf = (stop: number) => Math.min(Math.max((stop - DARKEST_STOP) / STOPS_PER_BIN, MARGIN), BINS - 1 - MARGIN)

  for (let y = 0, spot = 0; y < height; y++) {
    const row = Math.round(y / CELL) + MARGIN
    for (let x = 0; x < width; x++, spot++) {
      const cell = (row * across + Math.round(x / CELL) + MARGIN) * BINS + Math.round(binOf(stops[spot]))
      sums[cell] += stops[spot]
      weights[cell]++
    }
  }

  for (const step of [...steps, ...steps]) {
    sums = blurred(sums, step)
    weights = blurred(weights, step)
  }

  const around = new Float32Array(stops.length)

  for (let y = 0, spot = 0; y < height; y++) {
    const row = Math.floor(y / CELL)
    const rowPart = y / CELL - row
    for (let x = 0; x < width; x++, spot++) {
      const column = Math.floor(x / CELL)
      const columnPart = x / CELL - column
      const bin = binOf(stops[spot])
      const low = Math.floor(bin)
      const binPart = bin - low
      const corner = ((row + MARGIN) * across + column + MARGIN) * BINS + low
      let sum = 0
      let weight = 0

      for (let side = 0; side < 8; side++) {
        const share = (side & 1 ? binPart : 1 - binPart) * (side & 2 ? columnPart : 1 - columnPart) * (side & 4 ? rowPart : 1 - rowPart)
        const cell = corner + (side & 1 ? steps[0] : 0) + (side & 2 ? steps[1] : 0) + (side & 4 ? steps[2] : 0)
        sum += sums[cell] * share
        weight += weights[cell] * share
      }

      around[spot] = weight > 0 ? sum / weight : stops[spot]
    }
  }

  return around
}
