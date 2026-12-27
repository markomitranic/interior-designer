import { Box, Hand, MapPinPlus, Maximize, MousePointer2, Redo2, Ruler, Undo2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { activeTool, type Session, type SessionState, type Tool } from '../session/session'
import './Toolbar.css'

type ToolItem = {
  tool: Tool
  label: string
  shortcut: string
  hint: string
  icon: ReactNode
}

const tools: ToolItem[] = [
  { tool: 'pan', label: 'Pan', shortcut: 'Space', hint: 'Drag to pan the view', icon: <Hand size={18} strokeWidth={1.85} aria-hidden="true" /> },
  { tool: 'select', label: 'Select', shortcut: 'Esc', hint: 'Click to select, drag to move', icon: <MousePointer2 size={18} strokeWidth={1.85} aria-hidden="true" /> },
  { tool: 'measure', label: 'Measure', shortcut: 'M', hint: 'Distance between two points', icon: <Ruler size={18} strokeWidth={1.85} aria-hidden="true" /> },
  { tool: 'note', label: 'Note', shortcut: 'N', hint: 'Pin a to-do on the model', icon: <MapPinPlus size={18} strokeWidth={1.85} aria-hidden="true" /> },
]

function PlanIcon() {
  return (
    <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 4H20V20H14M8 20H4V4" />
      <path d="M4 11H12" />
      <path d="M8 20V14A6 6 0 0 1 14 20" />
    </svg>
  )
}

type ItemProps = {
  id: string
  label: string
  shortcut: string
  hint: string
  pressed?: boolean
  disabled?: boolean
  className?: string
  onClick: () => void
  children: ReactNode
}

function ToolbarButton({ id, label, shortcut, hint, pressed, disabled, className, onClick, children }: ItemProps) {
  return (
    <span className="toolbar-item">
      <button
        type="button"
        className={className}
        aria-label={label}
        aria-pressed={pressed}
        aria-describedby={id}
        disabled={disabled}
        onClick={onClick}
      >
        {children}
      </button>
      <span id={id} className="toolbar-tip" role="tooltip">
        <strong>
          {label}
          <kbd>{shortcut}</kbd>
        </strong>
        <span>{hint}</span>
      </span>
    </span>
  )
}

export function Toolbar({ session, state }: { session: Session, state: SessionState }) {
  const current = activeTool(state)
  const ready = Boolean(state.updatedAt)

  return (
    <div className="toolbar glass" role="toolbar" aria-label="Tools">
      <span className="toolbar-grip" aria-hidden="true" />
      <div className="toolbar-group" role="group" aria-label="Drawing tools">
        {tools.map(({ tool, label, shortcut, hint, icon }) => (
          <ToolbarButton
            key={tool}
            id={`tip-${tool}`}
            label={label}
            shortcut={shortcut}
            hint={hint}
            pressed={current === tool}
            className="toolbar-tool"
            onClick={() => session.setTool(tool)}
          >
            {icon}
          </ToolbarButton>
        ))}
      </div>
      <span className="toolbar-divider" aria-hidden="true" />
      <div className="toolbar-group" role="group" aria-label="View">
        <div className="toolbar-views" role="group" aria-label="Projection">
          <ToolbarButton
            id="tip-3d"
            label="3D"
            shortcut="V"
            hint="Stand in the model"
            pressed={!state.wantFlat}
            disabled={!ready}
            className="toolbar-view"
            onClick={() => session.setFlat(false)}
          >
            <Box size={15} strokeWidth={1.9} aria-hidden="true" />
            <span>3D</span>
          </ToolbarButton>
          <ToolbarButton
            id="tip-2d"
            label="2D"
            shortcut="V"
            hint="Flat floor plan"
            pressed={state.wantFlat}
            disabled={!ready}
            className="toolbar-view"
            onClick={() => session.setFlat(true)}
          >
            <PlanIcon />
            <span>2D</span>
          </ToolbarButton>
        </div>
        <ToolbarButton
          id="tip-fit"
          label="Show all"
          shortcut="F"
          hint="Show the whole plot"
          disabled={!ready}
          className="toolbar-tool"
          onClick={session.viewer.frame}
        >
          <Maximize size={17} strokeWidth={1.85} aria-hidden="true" />
        </ToolbarButton>
      </div>
      <span className="toolbar-divider" aria-hidden="true" />
      <div className="toolbar-group" role="group" aria-label="Undo and redo">
        <ToolbarButton
          id="tip-undo"
          label="Undo"
          shortcut="⌘Z"
          hint="Undo last layout change"
          disabled={!state.canUndo}
          className="toolbar-tool"
          onClick={session.undo}
        >
          <Undo2 size={17} strokeWidth={1.85} aria-hidden="true" />
        </ToolbarButton>
        <ToolbarButton
          id="tip-redo"
          label="Redo"
          shortcut="⇧⌘Z"
          hint="Redo last layout change"
          disabled={!state.canRedo}
          className="toolbar-tool"
          onClick={session.redo}
        >
          <Redo2 size={17} strokeWidth={1.85} aria-hidden="true" />
        </ToolbarButton>
      </div>
    </div>
  )
}
