import { Layers, MessageSquarePlus, Move, Scissors } from 'lucide-react'
import hydrangea from './garden/hydrangea.webp'
import rhododendron from './garden/rhododendron.webp'
import sitting from './garden/sitting.webp'
import { Stones, type Stone } from './Stones'
import plan from './story/plan.webp'
import { StoryWalk } from './StoryWalk'
import './Studio.css'

const onward: Stone[] = [
  [254, 18, 10],
  [226, 56, -8],
  [234, 96, 12],
  [214, 134, -6],
]

const capabilities = [
  {
    icon: Layers,
    title: 'Dollhouse view',
    text: 'A Sims-like camera gets the walls out of the way while you design.',
  },
  {
    icon: Scissors,
    title: 'Tailor made',
    text: 'No 3D library to dig through. Your AI creates custom models from your photos.',
  },
  {
    icon: Move,
    title: 'Move and rearrange',
    text: 'Add, remove, drag, rotate, group or set pieces aside.',
  },
  {
    icon: MessageSquarePlus,
    title: 'Pinned notes',
    text: 'Write and draw directly on the model to talk to your AI.',
  },
]

export function Studio() {
  return (
    <section className="studio-section" aria-labelledby="studio-title">
      <div className="section-head">
        <h2 id="studio-title">Work directly in the model</h2>
        <p>Edit the space, move furniture and measure. Then walk around and feel it.</p>
      </div>

      <div className="studio-stage">
        <img className="garden-prop prop-rhodo" src={rhododendron} alt="" aria-hidden="true" />
        <img className="garden-prop prop-hydrangea" src={hydrangea} alt="" aria-hidden="true" />
        <img className="garden-prop prop-sitting" src={sitting} alt="" aria-hidden="true" />

        <div className="studio-frames">
          <figure className="studio-card">
            <div className="studio-picture">
              <img src={plan} alt="2D orthographic floor plan of the living room on a 1 metre grid with 600 cm, 450 cm and 85 cm measuring tapes" loading="lazy" />
            </div>
            <figcaption>
              <strong>Measure your plan to the centimetre</strong>
              <span>An orthographic 2D or 3D plan, with true-to-life measurements.</span>
            </figcaption>
          </figure>

          <figure className="studio-card">
            <div className="studio-picture">
              <StoryWalk />
            </div>
            <figcaption>
              <strong>Walk inside your home</strong>
              <span>Stand in the rooms you planned, and feel your design in a whole new way.</span>
            </figcaption>
          </figure>
        </div>

        <ul className="studio-list">
          {capabilities.map(({ icon: Icon, title, text }) => (
            <li key={title}>
              <Icon size={20} strokeWidth={2.2} aria-hidden="true" />
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ul>
      </div>

      <div className="path"><Stones stones={onward} width={440} height={150} /></div>
    </section>
  )
}
