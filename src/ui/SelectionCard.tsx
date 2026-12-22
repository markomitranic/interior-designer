import { Copy, Group, MessageSquarePlus, Ungroup, X } from 'lucide-react'
import type { Selection, Session, SessionState } from '../session/session'
import { toast } from './toast'
import './SelectionCard.css'

const centimetres = (metres: number) => `${Math.round(metres * 100)}`

const LISTED = 4

type Props = { session: Session, state: SessionState, selection: Selection }

export function SelectionCard({ session, state, selection }: Props) {
  const { selected, group, groupable } = state
  const several = selected.length > 1
  const movable = state.plan && !state.preview && state.movable

  async function copy() {
    await navigator.clipboard.writeText(selection.name)
    toast('Name copied')
  }

  return (
    <aside className="selection glass" aria-label="Selected object" data-testid="selection">
      <div className="selection-head">
        <strong title={several ? selected.join('\n') : selection.name}>
          {several ? group ?? `${selected.length} objects` : selection.name}
        </strong>
        <button className="icon-button small" onClick={session.clearSelection} aria-label="Clear selection">
          <X size={14} />
        </button>
      </div>

      {several ? <Members names={selected} /> : <Measures selection={selection} />}

      <div className="selection-actions">
        {several ? (
          <>
            {groupable && (
              <button className="button quiet small" onClick={session.group} data-tip="Move them as one  ⌘G" data-tip-side="up">
                <Group size={15} />
                Group
              </button>
            )}
            {group && (
              <button className="button quiet small" onClick={session.ungroup} data-tip="Move them one by one  ⇧⌘G" data-tip-side="up">
                <Ungroup size={15} />
                Ungroup
              </button>
            )}
          </>
        ) : (
          <>
            <button className="button quiet small" onClick={session.noteAtSelection}>
              <MessageSquarePlus size={15} />
              Note here
            </button>
            <button className="button quiet small" onClick={copy}>
              <Copy size={14} />
              Copy name
            </button>
          </>
        )}
      </div>

      {movable && (
        <p className="selection-hint">Drag to move, right-drag to turn, ⇧ to snap</p>
      )}
    </aside>
  )
}

function Measures({ selection }: { selection: Selection }) {
  const [width, height, depth] = selection.size

  return (
    <dl>
      <div><dt>Width</dt><dd>{centimetres(width)}<small>cm</small></dd></div>
      <div><dt>Depth</dt><dd>{centimetres(depth)}<small>cm</small></dd></div>
      <div><dt>Height</dt><dd>{centimetres(height)}<small>cm</small></dd></div>
    </dl>
  )
}

function Members({ names }: { names: string[] }) {
  const listed = names.length > LISTED ? names.slice(0, LISTED - 1) : names

  return (
    <ul className="selection-members">
      {listed.map(name => <li key={name} title={name}>{name}</li>)}
      {listed.length < names.length && <li className="more">and {names.length - listed.length} more</li>}
    </ul>
  )
}
