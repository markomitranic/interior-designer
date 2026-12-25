import type { Reflections } from './mirrors'

export type Quality = { pixelRatio: number, shade: 'full' | 'half' | 'none', mirrors: Reflections }

export const FULL: Quality = { pixelRatio: 2, shade: 'full', mirrors: { most: 3, scale: 1 } }

const LIGHTER: Quality = { pixelRatio: 1.5, shade: 'half', mirrors: { most: 3, scale: 0.5 } }

const LIGHTEST: Quality = { pixelRatio: 1, shade: 'none', mirrors: { most: 1, scale: 0.5 } }

const BELOW_60 = 52
const BELOW_30 = 27
const FRAMES = 60
const HITCHES = 9
const STALL_MS = 500

export function createPace() {
  let quality = FULL
  let last: number | null = null
  let frames: number[] = []

  function count(now: number, moving: boolean) {
    const took = moving && last !== null ? now - last : Infinity
    last = moving ? now : null
    if (took > STALL_MS) return

    frames.push(took)
    if (frames.length < FRAMES) return

    const steady = frames.sort((one, other) => one - other).slice(0, -HITCHES)
    const rate = 1000 * steady.length / steady.reduce((sum, frame) => sum + frame)
    frames = []

    if (quality === FULL && rate < BELOW_60) quality = LIGHTER
    else if (quality === LIGHTER && rate < BELOW_30) quality = LIGHTEST
  }

  return { count, quality: () => quality, restart: () => { frames = []; last = null } }
}
