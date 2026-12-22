import type { CSSProperties } from 'react'
import first from './garden/stone-1.webp'
import second from './garden/stone-2.webp'
import third from './garden/stone-3.webp'
import fourth from './garden/stone-4.webp'
import './Stones.css'

export type Stone = [x: number, y: number, turn: number]

const shapes = [first, second, third, fourth]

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
