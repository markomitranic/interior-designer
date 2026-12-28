import * as THREE from 'three'
import { adjust, isAdjustable } from '../kit/adjustable'
import { build } from '../runtime/build'
import { aim } from '../viewer/aim'
import { followTime, shade } from '../viewer/bounds'
import { createFilm } from '../viewer/film'
import { createMirrors } from '../viewer/mirrors'
import { FULL } from '../viewer/pace'
import { print } from '../viewer/print'
import { createStage } from '../viewer/stage'
import { daylightOf } from '../viewer/sun'
import { standInForPage } from './browser'
import type { Answer, Question } from './workshop'

const WIDTH = 1280
const HEIGHT = 800

const renderer = new THREE.WebGLRenderer({ canvas: new OffscreenCanvas(1, 1) })
const { scene, sun, fit, setDaylight, setSeason, setWeather, when } = createStage(renderer, () => {})
const printed = new THREE.WebGLRenderTarget(WIDTH, HEIGHT)
const film = createFilm({ renderer, scene, sun, mirrors: createMirrors(renderer, scene), edgeSamples: FULL.edgeSamples, print: printed })

async function shoot({ address, look }: Question) {
  const { workshop, object, props, light, season = 'summer', weather = 'sunny' } = look
  const model = await build(address, workshop)
  const subject = object ? model.getObjectByName(object) : model
  if (!subject) throw new Error(`There is no object named “${object}” in ${workshop}.`)
  if (props && !isAdjustable(subject)) throw new Error('Give the adjustable object that these props are for.')
  const misfits = adjust(subject, props)
  if (misfits.length) throw new Error(misfits.join(' '))

  shade(model)
  scene.add(model)
  try {
    fit(new THREE.Box3().setFromObject(model))
    setSeason(season)
    setWeather(weather)
    setDaylight(daylightOf(light) ?? 'day')
    followTime(model, when())
    film.render(aim(look, subject, new THREE.Box3().setFromObject(subject), WIDTH / HEIGHT), FULL, null)
    return await print(renderer, printed, { type: 'image/png' })
  } finally {
    scene.remove(model)
  }
}

const reply = (answer: Answer) => postMessage(answer)

standInForPage()
onmessage = ({ data }: MessageEvent<Question>) => shoot(data).then(picture => reply({ picture }), error => reply({ error }))
