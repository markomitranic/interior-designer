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

const SMOOTH = 29
const ROUND_SECONDS = 20
const STALL_MS = 500

type Second = { frames: number, took: number }

const rateOf = (seconds: Second[]) => {
  const frames = seconds.reduce((sum, second) => sum + second.frames, 0)
  const took = seconds.reduce((sum, second) => sum + second.took, 0)
  return frames * 1000 / took
}

export function createPace() {
  let level: Level = 3
  let chosen: Level | null = null
  let last: number | null = null
  let second: Second = { frames: 0, took: 0 }
  let watched: Second[] = []
  let secondsInRound = 0
  let smoothRounds = 0
  let roundsToClimb = 1
  let climbed = false

  function restart() {
    last = null
    second = { frames: 0, took: 0 }
    watched = []
    secondsInRound = 0
  }

  function decide() {
    const smooth = rateOf(watched) >= SMOOTH
    if (!smooth && level > 1) {
      if (climbed) roundsToClimb *= 2
      climbed = false
      smoothRounds = 0
      level = level === 3 ? 2 : 1
    } else if (smooth && level < 3 && ++smoothRounds >= roundsToClimb) {
      climbed = true
      smoothRounds = 0
      level = level === 1 ? 2 : 3
    }
  }

  function count(now: number, moving: boolean) {
    if (chosen) return
    const took = moving && last !== null ? now - last : Infinity
    last = moving ? now : null
    if (took > STALL_MS) return

    second.frames++
    second.took += took
    if (second.took < 1000) return

    watched = [...watched, second].slice(-ROUND_SECONDS)
    second = { frames: 0, took: 0 }
    if (++secondsInRound < ROUND_SECONDS) return
    secondsInRound = 0
    decide()
  }

  function choose(next: Level | null) {
    chosen = next
    level = 3
    smoothRounds = 0
    roundsToClimb = 1
    climbed = false
    restart()
  }

  const current = () => chosen ?? level

  return {
    count,
    choose,
    restart,
    average: () => watched.length ? Math.round(rateOf(watched)) : null,
    quality: () => qualities[current()],
    moving: () => onTheMove[current()],
    atRest: () => chosen ? qualities[chosen] : settled[level],
  }
}
