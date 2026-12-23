import { ArrowUpRight, CodeXml, History } from 'lucide-react'
import type { SessionState } from '../session/session'
import { Keys, lookingAround } from './Keys'
import { Prompt } from './Prompt'
import { story } from './steps'
import './Help.css'

const FIRST_PROMPT = 'Read AGENTS.md in this folder. Then replace the sample room with a 3D model of my living room. First ask me for what you need: measurements or, even better, photos, floor plans, and product names or links for the furniture. When you are done, go into in-project assistant mode and listen for my to-dos.'

const anywhere = [
  ['F', 'Show everything'],
  ['R', 'Reset camera'],
  ['V', 'Floor plan, and back'],
  ['Space', 'Hold to pan'],
  ['L', 'Auto, day or evening light'],
  ['C', 'Walls down, cut, up, or with the roof'],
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
  ['Right-drag', 'Turn it, or ⌥ drag'],
  ['Ctrl', 'Move, turn or raise without snapping'],
  ['Shift-click', 'Select more'],
  ['Double-click', 'One piece of a group'],
  ['⌘ D', 'Duplicate'],
  ['⌫', 'Stow it, or delete a copy'],
  ['⌘ G', 'Group, ⇧ to ungroup'],
  ['⌘ Z', 'Undo, ⇧ to redo'],
]

type Props = { state: SessionState, name: string, showingHistory: boolean, toggleHistory: () => void }

export function Help({ state, name, showingHistory, toggleHistory }: Props) {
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
      </nav>

      <section>
        <h2>Start here</h2>
        <p>Open the folder <strong>{name}</strong> in your AI app and send it a first message, like this one.</p>
        <Prompt text={FIRST_PROMPT} label="Copy this prompt" />
      </section>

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
      </section>
    </div>
  )
}
