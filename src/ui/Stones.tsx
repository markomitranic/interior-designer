import type { CSSProperties } from 'react'
import first from './garden/stone-1.webp'
import second from './garden/stone-2.webp'
import third from './garden/stone-3.webp'
import fourth from './garden/stone-4.webp'
import './Stones.css'

export type Stone = [x: number, y: number, turn: number]

const shapes = [first, second, third, fourth]

const smooth = (from: number, to: number, at: number) => {
  const share = Math.min(1, Math.max(0, (at - from) / (to - from)))
  return share * share * (3 - 2 * share)
}

const trail = Array.from({ length: 58 }, (_, index) => {
  const down = index / 58
  const aside = smooth(0, 0.12, down) - smooth(0.88, 1, down)
  return { down, across: 48 + aside * (25 + 5 * Math.sin(down * 24)), turn: 12 * Math.sin(index * 2.4) }
})

export function Stones({ stones, width, height }: { stones: Stone[], width: number, height: number }) {
  return (
    <svg className="stones" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      {stones.map(([x, y, turn], index) => (
        <g key={index} transform={`translate(${x} ${y}) rotate(${turn})`}>
          <image style={{ '--stone': index } as CSSProperties} href={shapes[index % shapes.length]} x={-25.6} y={-20} width={51.2} height={40} />
        </g>
      ))}
    </svg>
  )
}

export function Trail() {
  return (
    <svg className="stones trail" aria-hidden="true">
      {trail.map(({ down, across, turn }, index) => (
        <svg key={index} x={`${across}%`} y={`${down * 100}%`} overflow="visible">
          <g transform={`rotate(${turn})`}>
            <image style={{ '--down': down } as CSSProperties} href={shapes[index % shapes.length]} x={-21} y={-16.4} width={42} height={32.8} />
          </g>
        </svg>
      ))}
    </svg>
  )
}
