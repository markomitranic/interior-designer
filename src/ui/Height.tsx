import { useEffect, useRef, useState } from 'react'
import type { Session } from '../session/session'
import { TALL } from '../viewer/viewer'
import { held, stopAt, stops } from './heights'
import { useStirring } from './useStirring'
import { Wheel, type Mark, type Switch } from './Wheel'

const TOP = 300
const LOWEST = 15
const NOTCH = 10
const NOTCHES = 14
const PER_CM = 1.6

export function Height({ session, other }: { session: Session, other?: Switch }) {
  const read = () => Math.round(session.viewer.height() * 100)
  const [height, setHeight] = useState(read)
  const changing = useStirring(session.viewer.onCameraChange, read)
  const turned = useRef(height)
  const stop = stopAt(height)
  const middle = Math.round(height / NOTCH)

  useEffect(() => session.viewer.onCameraChange(() => setHeight(read())), [session])

  const up = (at: number) => (at - height) * PER_CM
  const notches: Mark[] = Array.from({ length: NOTCHES * 2 + 1 }, (_, index) => (middle + index - NOTCHES) * NOTCH)
    .filter(at => at >= 0)
    .map(at => ({ key: String(at), up: up(at) }))
  const figures: Mark[] = stops.map(({ name, height: at, picture }) => ({
    key: name,
    up: up(at),
    kind: at === TALL * 100 ? 'eye' : 'stop',
    engraved: <img src={picture} alt="" draggable={false} />,
  }))

  function turn(pixels: number) {
    const { viewer } = session
    const level = viewer.level()
    const lowest = viewer.isLowestFloor() ? LOWEST : -Infinity
    const highest = viewer.isHighestFloor() ? Math.max(TOP, height) : Infinity
    turned.current = Math.min(highest, Math.max(lowest, turned.current + pixels / PER_CM))
    viewer.setHeight(held(turned.current) / 100)
    if (viewer.level() !== level) turned.current = read()
  }

  return (
    <Wheel
      className="height"
      name="First Person"
      other={other}
      stirring={changing}
      value={<>
        {height} cm
        {stop && <img src={stop.picture} alt={stop.name} />}
      </>}
      marks={[...notches, ...figures]}
      onGrab={() => { turned.current = height }}
      onTurn={turn}
      onLetGo={() => {}}
      input={{
        'aria-label': 'Your height',
        value: Math.min(TOP, Math.max(0, height)),
        min: 0,
        max: TOP,
        onChange: event => session.viewer.setHeight(event.target.valueAsNumber / 100),
      }}
    />
  )
}
