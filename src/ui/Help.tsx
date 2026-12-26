import { ArrowUpRight, CodeXml, History, MonitorDown } from 'lucide-react'
import { install, installApp } from '../install'
import type { SessionState } from '../session/session'
import { useStore } from '../session/store'
import { Keys, lookingAround } from './Keys'
import { story } from './steps'
import './Help.css'

const anywhere = [
  ['F', 'Show everything, from above'],
  ['R', 'Back to where you started, or take a picture in View'],
  ['V', 'Floor plan, and back to where you stood'],
  ['Space', 'Hold to pan'],
  ['L', 'Auto, day or evening light'],
  ['C', 'Walls down, dollhouse, walls up or full, in 3D'],
  ['PgUp PgDn', 'Change floor'],
  ['N', 'Add a to-do'],
  ['M', 'Measure. ⇧ keeps it straight, Ctrl stops snapping'],
  ['P', 'Edit or View'],
  ['B', 'Hide the sidebar'],
  ['H', 'History'],
  ['?', 'Help'],
]

const arranging = [
  ['Drag', 'Move what you selected'],
  ['⌥ Drag', 'Circle around it to turn it, or use its turn handle'],
  ['Ctrl', 'Move, turn or raise without snapping'],
  ['Shift-click', 'Select more'],
  ['Double-click', 'One piece of a group'],
  ['⌘ D', 'Duplicate'],
  ['⌫', 'Stow it, or delete a copy'],
  ['⌘ G', 'Group, ⇧ to ungroup'],
  ['⌘ Z', 'Undo, ⇧ to redo'],
]

const painting = [
  ['Click', 'Paint the wall or the floor under the brush'],
  ['Shift-click', 'Paint every wall of the room'],
  ['Esc', 'Put the brush away'],
]

type Props = { state: SessionState, showingHistory: boolean, toggleHistory: () => void }

export function Help({ state, showingHistory, toggleHistory }: Props) {
  const { offer } = useStore(install)

  return (
    <div className="help-panel">
      <nav aria-label="Project">
        <button className="button secondary small" aria-pressed={showingHistory} onClick={toggleHistory} title="Every version so far  H">
          <History size={15} />
          History
          {state.history.length > 0 && <small>{state.history.length}</small>}
        </button>
        <a className="button secondary small" href="https://github.com/markomitranic/interior-designer" target="_blank" rel="noreferrer">
          <CodeXml size={15} />
          Open source
          <ArrowUpRight size={13} />
        </a>
        {offer && (
          <button className="button secondary small" onClick={installApp}>
            <MonitorDown size={15} />
            Install app
          </button>
        )}
      </nav>

      <section>
        <h2>How it works</h2>
        <ol aria-label="How it works">
          {story.map((step, index) => (
            <li key={step.title}>
              <div className="step-picture">{step.picture}</div>
              <h3><span className="plate" aria-hidden="true">{index + 1}</span>{step.title}</h3>
              <p>{step.text}</p>
              {step.more}
            </li>
          ))}
        </ol>
      </section>

      <section>
        <h2>Shortcuts</h2>
        <Keys rows={anywhere} />
        <h3>Looking around</h3>
        <Keys rows={lookingAround} />
        <h3>Moving furniture, in Edit</h3>
        <Keys rows={arranging} />
        <h3>Painting, from Walls & floors</h3>
        <Keys rows={painting} />
      </section>
    </div>
  )
}
