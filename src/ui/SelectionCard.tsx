import { Copy, MessageSquarePlus, X } from 'lucide-react'
import type { Selection, Session } from '../session/session'
import { toast } from './toast'
import './SelectionCard.css'

const centimetres = (metres: number) => `${Math.round(metres * 100)}`

export function SelectionCard({ session, selection }: { session: Session, selection: Selection }) {
  const [width, height, depth] = selection.size

  async function copy() {
    await navigator.clipboard.writeText(selection.name)
    toast('Name copied')
  }

  return (
    <aside className="selection glass" aria-label="Selected object" data-testid="selection">
      <div className="selection-head">
        <strong title={selection.name}>{selection.name}</strong>
        <button className="icon-button small" onClick={session.clearSelection} aria-label="Clear selection">
          <X size={14} />
        </button>
      </div>
      <dl>
        <div><dt>Width</dt><dd>{centimetres(width)}<small>cm</small></dd></div>
        <div><dt>Depth</dt><dd>{centimetres(depth)}<small>cm</small></dd></div>
        <div><dt>Height</dt><dd>{centimetres(height)}<small>cm</small></dd></div>
      </dl>
      <div className="selection-actions">
        <button className="button quiet small" onClick={session.noteAtSelection} disabled={!selection.point}>
          <MessageSquarePlus size={15} />
          Note here
        </button>
        <button className="button quiet small" onClick={copy}>
          <Copy size={14} />
          Copy name
        </button>
      </div>
    </aside>
  )
}
