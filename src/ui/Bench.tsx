import { useState } from 'react'
import { Compare } from './Compare'
import birch from './garden/birch.webp'
import { showcase } from './scenes'
import { Stones, type Stone } from './Stones'
import './Bench.css'

const onward: Stone[] = [
  [180, 18, -8],
  [212, 54, 12],
  [200, 94, -10],
  [224, 132, 8],
]

export function Bench() {
  const [index, setIndex] = useState(0)
  const scene = showcase[index]

  return (
    <section className="bench" id="examples" aria-labelledby="bench-title">
      <div className="section-head">
        <h2 id="bench-title">Ask for it, and your AI builds it</h2>
        <p>Nothing comes from a fixed catalog. Walls, custom joinery and real products are all modelled to size.</p>
      </div>

      <div className="bench-stage">
        <img className="garden-prop prop-birch" src={birch} alt="" aria-hidden="true" />

        <div className="bench-tabs" role="group" aria-label="Examples">
          {showcase.map((item, current) => (
            <button
              key={item.title}
              type="button"
              aria-pressed={current === index}
              onClick={() => setIndex(current)}
            >
              {item.title}
            </button>
          ))}
        </div>

        <div className="bench-board">
          <div className="ask-request" aria-live="polite">
            <small>{scene.label}</small>
            <blockquote>{scene.ask}</blockquote>
            {scene.photo && <img src={scene.photo} alt={scene.photoAlt ?? ''} />}
          </div>
          <div className="bench-visual">
            <Compare key={index} before={scene.before} after={scene.after} alt={scene.alt} rest={scene.rest} />
          </div>
          <p className="ask-result" aria-live="polite">{scene.did}</p>
        </div>
      </div>

      <Stones stones={onward} width={440} height={150} />
    </section>
  )
}
