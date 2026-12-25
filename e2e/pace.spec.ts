import { expect, test } from '@playwright/test'
import { createPace, FULL } from '../src/viewer/pace'

function move(pace: ReturnType<typeof createPace>, frames: number, took: (frame: number) => number, start = 0) {
  let now = start
  for (let frame = 0; frame <= frames; frame++) pace.count(now += took(frame), true)
  return now
}

const at = (rate: number) => () => 1000 / rate

test('a smooth viewer keeps full quality, on any screen and through the odd hitch', () => {
  for (const rate of [60, 120]) {
    const pace = createPace()
    move(pace, 600, at(rate))
    expect(pace.quality()).toBe(FULL)
  }

  const hitching = createPace()
  move(hitching, 600, frame => frame % 20 === 0 ? 150 : 1000 / 60)
  expect(hitching.quality()).toBe(FULL)
})

test('quality drops a step below 60 frames a second and another below 30, and stays there', () => {
  const pace = createPace()
  const slowed = move(pace, 60, at(40))
  const lighter = pace.quality()
  expect(lighter.pixelRatio).toBeLessThan(FULL.pixelRatio)

  const struggling = move(pace, 200, at(40), slowed)
  expect(pace.quality()).toBe(lighter)

  const crawling = move(pace, 120, at(20), struggling)
  const lightest = pace.quality()
  expect(lightest.pixelRatio).toBeLessThan(lighter.pixelRatio)

  move(pace, 600, at(120), crawling)
  expect(pace.quality()).toBe(lightest)
})

test('standing still and long freezes don’t count as slow', () => {
  const pace = createPace()
  for (let frame = 0; frame < 600; frame++) pace.count(frame * 100, frame % 2 === 0)
  move(pace, 600, () => 2000, 100_000)
  expect(pace.quality()).toBe(FULL)
})
