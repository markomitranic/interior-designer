import type { ReactNode } from 'react'
import apple from './garden/apple.webp'
import bicycle from './garden/bicycle.webp'
import birch from './garden/birch.webp'
import box from './garden/box.webp'
import fountain from './garden/fountain.webp'
import hydrangea from './garden/hydrangea.webp'
import rhododendron from './garden/rhododendron.webp'
import sitting from './garden/sitting.webp'
import { Stones, type Stone } from './Stones'
import { story } from './steps'
import { Tour } from './Tour'
import './Storyline.css'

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

const toTheGate: Stone[] = [
  [214, 22, 6],
  [226, 66, -10],
  [212, 112, 12],
  [226, 158, -6],
  [216, 204, 10],
  [226, 250, -12],
  [214, 296, 6],
]

const planted = [
  <img className="birch" src={birch} alt="" />,
  <><img className="rhododendron" src={rhododendron} alt="" /><img className="hydrangea" src={hydrangea} alt="" /></>,
  <img className="bicycle" src={bicycle} alt="" />,
  <><img className="apple" src={apple} alt="" /><img className="fountain" src={fountain} alt="" /><img className="box" src={box} alt="" /><img className="sitting" src={sitting} alt="" /></>,
]

export function Storyline({ children }: { children: ReactNode }) {
  return (
    <section className="storyline" id="how-it-works" aria-labelledby="storyline-title">
      <h2 id="storyline-title">From an empty folder to your own home</h2>
      <ol>
        {story.map((step, index) => (
          <li key={step.title}>
            {step.scenes ? <Tour number={index + 1} title={step.title} text={step.text} scenes={step.scenes} /> : (
              <>
                <div className="step-picture">{step.picture}</div>
                <div className="story-text">
                  <h3><span className="plate" aria-hidden="true">{index + 1}</span>{step.title}</h3>
                  <p>{step.text}</p>
                  {step.more}
                </div>
              </>
            )}
            <Stones stones={index === story.length - 1 ? home : across} width={440} height={176} />
            <div className="planted" aria-hidden="true">{planted[index]}</div>
          </li>
        ))}
      </ol>
      <div className="storyline-end">
        {children}
        <Stones stones={toTheGate} width={440} height={270} />
      </div>
    </section>
  )
}
