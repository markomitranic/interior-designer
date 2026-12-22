import { Copy, X } from 'lucide-react'
import type { Opened } from '../folder/projects'
import { toast } from './toast'
import './GetStarted.css'

const PROMPT = 'Read AGENTS.md in this folder. Then replace the sample room with a 3D model of my living room. Ask me for the measurements and the furniture you need first.'

const camera = [
  ['Drag', 'Orbit'],
  ['Right-drag', 'Pan'],
  ['Scroll', 'Zoom, all the way in to see through your eyes'],
  ['W A S D', 'Move'],
  ['Q E', 'Turn'],
  ['Space Shift', 'Up and down'],
  ['Double-click', 'Fly to an object'],
]

const arranging = [
  ['Drag', 'Move what you selected'],
  ['Right-drag', 'Turn it, or ⌥ drag'],
  ['Shift', 'While turning, snap to 15°, 45°, 90°'],
  ['Shift-click', 'Select more'],
  ['Double-click', 'One piece of a group'],
  ['⌘ G', 'Group, ⇧ to ungroup'],
  ['⌘ Z', 'Undo, ⇧ to redo'],
]

const tools = [
  ['F', 'Show everything'],
  ['R', 'Reset camera'],
  ['L', 'Auto, day or evening light'],
  ['P', 'Plan or 3D'],
  ['C', 'Walls up, cutaway, down'],
  ['PgUp PgDn', 'Change floor'],
  ['N', 'Pin a note'],
  ['H', 'History'],
]

type Props = { project: Opened, welcome: boolean, onClose: () => void }

export function GetStarted({ project, welcome, onClose }: Props) {
  async function copy() {
    await navigator.clipboard.writeText(PROMPT)
    toast('Prompt copied')
  }

  return (
    <aside className="get-started glass" aria-label="How it works" data-testid="get-started">
      <button className="icon-button small close" onClick={onClose} aria-label="Close">
        <X size={15} />
      </button>

      <h2>{welcome ? 'Your project is ready' : 'How it works'}</h2>
      <ol className="steps">
        <li>Open the folder <strong>{project.name}</strong> in your AI tool, like Claude Code, Codex or Cursor.</li>
        <li>Tell it what to build. It finds the instructions in <code>AGENTS.md</code>.</li>
        <li>Watch the model change here as it works. Click things and pin notes to show it what you mean.</li>
        <li>Can’t decide? Ask for two or three options, and flip between them on the left.</li>
      </ol>

      <div className="prompt">
        <p>{PROMPT}</p>
        <button className="button secondary small" onClick={copy}>
          <Copy size={14} />
          Copy a first prompt
        </button>
      </div>

      {!welcome && (
        <div className="keys">
          <dl>
            {camera.map(([keys, action]) => <div key={action}><dt>{keys.split(' ').map(key => <kbd key={key}>{key}</kbd>)}</dt><dd>{action}</dd></div>)}
          </dl>
          <dl>
            {tools.map(([keys, action]) => <div key={action}><dt>{keys.split(' ').map(key => <kbd key={key}>{key}</kbd>)}</dt><dd>{action}</dd></div>)}
          </dl>
          <h3>Arranging in plan</h3>
          <dl>
            {arranging.map(([keys, action]) => <div key={action}><dt>{keys.split(' ').map(key => <kbd key={key}>{key}</kbd>)}</dt><dd>{action}</dd></div>)}
          </dl>
        </div>
      )}
    </aside>
  )
}
