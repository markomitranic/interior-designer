import type { Measured } from '../viewer/ruler'
import type { Viewer } from '../viewer/viewer'
import { steady, type Point } from './useEachFrame'

export type Distance = { from: Point, to: Point, ends: Point[], label: string, at: Point }

const MIN_LABEL = 46
const ASIDE = 20

export const centimetres = (metres: number) => `${Math.round(metres * 100)} cm`

function across(from: Point, to: Point, reach: number) {
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1
  return { x: -(to.y - from.y) / length * reach, y: (to.x - from.x) / length * reach }
}

function ticks({ from, to, ends }: Distance) {
  const side = across(from, to, 5)
  return ends.map(end => `M${end.x - side.x},${end.y - side.y}L${end.x + side.x},${end.y + side.y}`).join('')
}

function labelAt(from: Point, to: Point) {
  const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }
  if (Math.hypot(to.x - from.x, to.y - from.y) >= MIN_LABEL) return middle

  const side = across(from, to, ASIDE)
  return { x: middle.x + Math.abs(side.x), y: middle.y - Math.abs(side.y) }
}

export function distanceOnScreen(viewer: Viewer, { from, to }: Measured, length: number, shortest: number): Distance[] {
  const line = viewer.lineOnScreen({ from, to })
  if (!line) return []

  const start = steady(line.from)
  const end = steady(line.to)
  if (Math.hypot(end.x - start.x, end.y - start.y) < shortest) return []
  return [{ from: start, to: end, ends: [...(line.startShows ? [start] : []), ...(line.endShows ? [end] : [])], label: centimetres(length), at: labelAt(start, end) }]
}

export const centredOn = ({ x, y }: Point) => ({ transform: `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)` })

export function Lines({ distances }: { distances: Distance[] }) {
  return (
    <svg>
      {distances.map((distance, index) => (
        <g key={index} className="distance">
          <line x1={distance.from.x} y1={distance.from.y} x2={distance.to.x} y2={distance.to.y} />
          <path d={ticks(distance)} />
        </g>
      ))}
    </svg>
  )
}

export function Distances({ distances }: { distances: Distance[] }) {
  return (
    <>
      <Lines distances={distances} />
      {distances.map(({ at, label }, index) => <span key={index} className="guide-label" style={centredOn(at)}>{label}</span>)}
    </>
  )
}
