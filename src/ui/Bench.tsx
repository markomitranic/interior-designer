import { useEffect, useRef, useState } from 'react'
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
  const steps = useRef<HTMLDivElement>(null)
  const [index, setIndex] = useState(0)

  useEffect(() => {
    const all = [...steps.current!.children]
    const observer = new IntersectionObserver(entries => {
      const reached = entries.find(entry => entry.isIntersecting)
      if (reached) setIndex(all.indexOf(reached.target))
    }, { rootMargin: '0px 0px -100% 0px' })

    all.forEach(step => observer.observe(step))
    return () => observer.disconnect()
  }, [])

  function choose(next: number) {
    setIndex(next)
    steps.current?.children[next].scrollIntoView({ behavior: 'instant' })
  }

  return (
    <section className="bench" id="examples" aria-labelledby="bench-title">
      <div className="bench-track">
        <div className="bench-steps" ref={steps} aria-hidden="true">
          {showcase.map(({ title }) => <div key={title} />)}
        </div>

        <div className="bench-pin">
          <div className="bench-content">
            <div className="section-head">
              <h2 id="bench-title">Ask for it, and your AI builds it</h2>
              <p>Walls, custom joinery and real products, all modelled to size.</p>
            </div>

            <div className="bench-stage">
              <img className="garden-prop prop-birch" src={birch} alt="" aria-hidden="true" />

              <div className="bench-tabs" role="group" aria-label="Examples">
                {showcase.map(({ title }, current) => (
                  <button key={title} type="button" aria-pressed={current === index} onClick={() => choose(current)}>
                    {title}
                  </button>
                ))}
              </div>

              <div className="bench-board">
                {showcase.map((scene, current) => (
                  <div key={scene.title} className={`bench-scene${current === index ? ' current' : ''}`}>
                    <div className="ask-request">
                      <small>{scene.label}</small>
                      {scene.quote ? <blockquote>“{scene.quote}”</blockquote> : <p>{scene.action}</p>}
                      {scene.photo && <img src={scene.photo} alt={scene.photoAlt} />}
                    </div>
                    <div className="bench-visual">
                      <Compare before={scene.before} after={scene.after} alt={scene.alt} rest={scene.rest} />
                    </div>
                    <p className="ask-result">{scene.did}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      <Stones stones={onward} width={440} height={150} />
    </section>
  )
}
