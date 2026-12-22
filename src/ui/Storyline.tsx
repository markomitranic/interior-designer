import type { CSSProperties, ReactNode } from 'react'
import { story } from './steps'
import './Storyline.css'

type Stone = [x: number, y: number, turn: number]

const across: Stone[] = [
  [24, 16, -8],
  [38, 54, 14],
  [80, 82, -10],
  [134, 92, 6],
  [190, 86, -12],
  [246, 88, 8],
  [302, 82, -6],
  [358, 92, 12],
  [400, 120, -14],
  [416, 158, 6],
]

const home: Stone[] = [
  [24, 16, -8],
  [38, 54, 14],
  [80, 82, -10],
  [134, 92, 6],
  [186, 104, -12],
  [218, 144, 8],
]

export function Storyline({ children }: { children: ReactNode }) {
  return (
    <section className="storyline" id="how-it-works" aria-labelledby="storyline-title">
      <h2 id="storyline-title">From an empty folder to your own home</h2>
      <ol>
        {story.map((step, index) => (
          <li key={step.title}>
            <div className="step-picture">{step.picture}</div>
            <div className="story-text">
              <h3><span aria-hidden="true">{index + 1}</span>{step.title}</h3>
              <p>{step.text}</p>
              {step.more}
            </div>
            <Stones stones={index === story.length - 1 ? home : across} />
          </li>
        ))}
      </ol>
      <div className="storyline-end">{children}</div>
    </section>
  )
}

function Stones({ stones }: { stones: Stone[] }) {
  return (
    <svg className="stones" viewBox="0 0 440 176" aria-hidden="true">
      {stones.map(([x, y, turn], index) => (
        <g key={index} transform={`translate(${x} ${y}) rotate(${turn})`}>
          <path style={{ '--stone': index } as CSSProperties} d="M-19 -3C-18 -10 -9 -13 0 -13C10 -13 18 -9 20 -2C21 6 13 12 3 13C-8 14 -20 8 -19 -3Z" />
        </g>
      ))}
    </svg>
  )
}
