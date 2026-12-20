import { useEffect, useRef, useState } from 'react'
import type { Opened } from '../folder/projects'
import { createSession, type Session } from '../session/session'
import { useStore } from '../session/store'
import { ActionBar } from './ActionBar'
import { ErrorSheet } from './ErrorSheet'
import { GetStarted } from './GetStarted'
import { HistoryPanel, PreviewBanner } from './History'
import { Notes } from './Notes'
import { ProjectBar } from './ProjectBar'
import { SelectionCard } from './SelectionCard'
import { useShortcuts } from './shortcuts'
import { ViewBar } from './ViewBar'
import './Workspace.css'

type Props = { project: Opened, onLeave: () => void }

const CLICK_SLOP = 5

export function Workspace({ project, onLeave }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [session, setSession] = useState<Session | null>(null)

  useEffect(() => {
    const created = createSession(project.folder, canvas.current!)
    setSession(created)
    document.title = `${project.name} – Interior Designer`

    return () => {
      created.dispose()
      document.title = 'Interior Designer'
    }
  }, [project])

  return (
    <div className="workspace">
      <canvas ref={canvas} className="stage" tabIndex={-1} />
      {session && <Overlays session={session} project={project} onLeave={onLeave} canvas={canvas.current!} />}
    </div>
  )
}

type OverlayProps = { session: Session, project: Opened, onLeave: () => void, canvas: HTMLCanvasElement }

function Overlays({ session, project, onLeave, canvas }: OverlayProps) {
  const state = useStore(session.store)
  const [panel, setPanel] = useState<'history' | 'help' | null>(null)
  const toggle = (next: 'history' | 'help') => setPanel(current => current === next ? null : next)

  useEffect(() => {
    let down = { x: 0, y: 0 }
    const press = (event: PointerEvent) => { down = { x: event.clientX, y: event.clientY } }
    const release = (event: PointerEvent) => {
      if (event.button !== 0 || Math.hypot(event.clientX - down.x, event.clientY - down.y) > CLICK_SLOP) return
      session.click(event.clientX, event.clientY)
    }
    const focus = (event: MouseEvent) => session.focus(event.clientX, event.clientY)

    canvas.addEventListener('pointerdown', press)
    canvas.addEventListener('pointerup', release)
    canvas.addEventListener('dblclick', focus)

    return () => {
      canvas.removeEventListener('pointerdown', press)
      canvas.removeEventListener('pointerup', release)
      canvas.removeEventListener('dblclick', focus)
    }
  }, [session, canvas])

  useShortcuts(session, state, { toggle, close: () => setPanel(null), panel })

  return (
    <div className={`overlays ${state.placing ? 'placing' : ''}`}>
      <ProjectBar name={project.name} state={state} onLeave={onLeave} />
      {state.preview ? <PreviewBanner session={session} snapshot={state.preview} /> : <ViewBar session={session} state={state} />}
      <ActionBar session={session} state={state} panel={panel} toggle={toggle} name={project.name} />
      <Notes session={session} state={state} />
      {state.selection && !state.draft && <SelectionCard session={session} selection={state.selection} />}
      {state.error && <ErrorSheet error={state.error} hasModel={state.hasModel} />}
      {state.placing && <div className="placing-hint glass">Click where the note goes <kbd>Esc</kbd></div>}
      {state.walking && !state.placing && (
        <div className="walking-hint glass">
          <span>Eye level</span>
          <span className="walking-keys">Drag to look around <kbd>W A S D</kbd> to walk. Scroll out to step back.</span>
        </div>
      )}
      {panel === 'history' && <HistoryPanel session={session} state={state} onClose={() => setPanel(null)} />}
      <GetStarted project={project} open={panel === 'help'} onClose={() => setPanel(null)} />
      {state.phase === 'loading' && !state.hasModel && <div className="loading">Loading the model…</div>}
    </div>
  )
}
