import type { Reflections } from './mirrors'

export type Level = 1 | 2 | 3

export type Quality = { level: Level, pixelRatio: number, edgeSamples: number, shadows: boolean, shade: 'full' | 'half' | 'none', mirrors: Reflections, sky: number }

export const FULL: Quality = { level: 3, pixelRatio: 2, edgeSamples: 4, shadows: true, shade: 'full', mirrors: { most: 3, scale: 1, blurred: false }, sky: 1024 }

const LIGHTER: Quality = { level: 2, pixelRatio: 1, edgeSamples: 2, shadows: true, shade: 'half', mirrors: { most: 3, scale: 0.75, blurred: false }, sky: 512 }

const LIGHTEST: Quality = { level: 1, pixelRatio: 1, edgeSamples: 0, shadows: false, shade: 'none', mirrors: { most: 3, scale: 0.25, blurred: true }, sky: 256 }

const qualities: Record<Level, Quality> = { 1: LIGHTEST, 2: LIGHTER, 3: FULL }

const onTheMove: Record<Level, Quality> = {
  1: { ...LIGHTEST, mirrors: 'kept' },
  2: { ...LIGHTER, mirrors: 'kept' },
  3: { ...FULL, pixelRatio: 1, shade: 'half' },
}

const settled: Record<Level, Quality> = { 1: { ...FULL, mirrors: LIGHTEST.mirrors }, 2: FULL, 3: FULL }

const BELOW_60 = 55
const BELOW_30 = 28
const SLOW_SECONDS = 10
const STALL_MS = 500

export function createPace() {
  let quality = FULL
  let chosen: Quality | null = null
  let last: number | null = null
  let second = { frames: 0, took: 0 }
  let slowSeconds = 0

  const isSlow = (rate: number) => (quality === FULL && rate < BELOW_60) || (quality === LIGHTER && rate < BELOW_30)

  function count(now: number, moving: boolean) {
    const took = moving && last !== null ? now - last : Infinity
    last = moving ? now : null
    if (chosen || took > STALL_MS) return

    second.frames++
    second.took += took
    if (second.took < 1000) return

    slowSeconds = isSlow(second.frames * 1000 / second.took) ? slowSeconds + 1 : 0
    second = { frames: 0, took: 0 }
    if (slowSeconds < SLOW_SECONDS) return

    quality = quality === FULL ? LIGHTER : LIGHTEST
    slowSeconds = 0
  }

  function restart() {
    last = null
    second = { frames: 0, took: 0 }
    slowSeconds = 0
  }

  function choose(level: Level | null) {
    chosen = level && qualities[level]
    quality = FULL
    restart()
  }

  const current = () => chosen ?? quality

  return { count, choose, restart, quality: current, moving: () => onTheMove[current().level], atRest: () => chosen ?? settled[quality.level] }
}
