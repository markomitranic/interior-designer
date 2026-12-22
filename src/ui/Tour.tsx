import type { CSSProperties } from 'react'
import type { Scene } from './steps'
import './Tour.css'

type Props = { number: number, title: string, text: string, scenes: Scene[] }

export function Tour({ number, title, text, scenes }: Props) {
  return (
    <div className="tour">
      <div className="tour-stage">
        <div className="story-text">
          <h3><span className="plate" aria-hidden="true">{number}</span>{title}</h3>
          <p>{text}</p>
        </div>

        <div className="step-picture">
          <div className="scenes">
            {scenes.map((scene, index) => <div key={scene.title} className="scene" style={{ '--scene': index } as CSSProperties}>{scene.picture}</div>)}
          </div>
        </div>

        <ul className="captions">
          {scenes.map(scene => (
            <li key={scene.title}>
              <h4>{scene.title}</h4>
              <p>{scene.text}</p>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
