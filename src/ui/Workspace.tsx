import { useEffect, useRef, useState } from 'react'
import type { Opened } from '../folder/projects'
import { createSession, type Session } from '../session/session'
import { useStore } from '../session/store'
import { ActionBar } from './ActionBar'
import { Crosshair, Guides } from './Arranging'
import { ErrorSheet } from './ErrorSheet'
import { GetStarted } from './GetStarted'
import { Height } from './Height'
import { HistoryPanel, PreviewBanner } from './History'
import { Pins } from './Pins'
import { ProjectBar } from './ProjectBar'
import { Sidebar } from './Sidebar'
import { useShortcuts } from './shortcuts'
import { ViewBar } from './ViewBar'
import './Workspace.css'

export type Panel = 'history' | 'help' | 'welcome' | null

type Props = { project: Opened, onLeave: () => void }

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
      {session && <Overlays session={session} project={project} onLeave={onLeave} />}
    </div>
  )
}

type OverlayProps = { session: Session, project: Opened, onLeave: () => void }

function Overlays({ session, project, onLeave }: OverlayProps) {
  const state = useStore(session.store)
  const [panel, setPanel] = useState<Panel>(project.fresh ? 'welcome' : null)
  const toggle = (next: Panel) => setPanel(current => current === next ? null : next)

  const planning = state.mode === 'plan' && !state.preview

  useShortcuts(session, panel, setPanel)

  return (
    <div className={`overlays ${state.placing ? 'placing' : ''} ${planning ? 'plan' : ''}`}>
      {planning && <Guides session={session} />}
      {planning && <Crosshair session={session} />}
      <Pins session={session} state={state} />
      <ProjectBar name={project.name} state={state} onLeave={onLeave} />
      {state.preview ? <PreviewBanner session={session} snapshot={state.preview} /> : <ViewBar session={session} state={state} />}
      <ActionBar session={session} state={state} panel={panel} toggle={toggle} />
      {state.mode === 'explore' && state.view === '3d' && !state.preview && <Height session={session} />}
      {!state.preview && <Sidebar session={session} state={state} name={project.name} />}
      {state.error && <ErrorSheet error={state.error} hasModel={Boolean(state.updatedAt)} />}
      {state.placing && <div className="placing-hint glass">Click where the to-do goes <kbd>Esc</kbd></div>}
      {panel === 'history' && <HistoryPanel session={session} state={state} onClose={() => setPanel(null)} />}
      {(panel === 'help' || panel === 'welcome') && <GetStarted project={project} welcome={panel === 'welcome'} onClose={() => setPanel(null)} />}
      {!state.updatedAt && !state.error && <div className="model-loading">Loading the model…</div>}
    </div>
  )
}
