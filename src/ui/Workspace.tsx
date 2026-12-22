import { useEffect, useRef, useState } from 'react'
import type { Opened } from '../folder/projects'
import { createSession, type Session } from '../session/session'
import { useStore } from '../session/store'
import { Crosshair, Guides } from './Arranging'
import { Details } from './Details'
import { ErrorSheet } from './ErrorSheet'
import { FrameRate } from './FrameRate'
import { Height } from './Height'
import { HistoryPanel, PreviewBanner } from './History'
import { ModeSwitch } from './ModeSwitch'
import { Pins } from './Pins'
import { ProjectBar } from './ProjectBar'
import { Sidebar } from './Sidebar'
import { useShortcuts } from './shortcuts'
import { ViewBar } from './ViewBar'
import { Walking } from './Walking'
import './Workspace.css'

type Props = { project: Opened, onLeave: () => void }

export function Workspace({ project, onLeave }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [session, setSession] = useState<Session | null>(null)

  useEffect(() => {
    const created = createSession(project.folder, canvas.current!)
    if (project.fresh) created.setPanel('help')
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
      <FrameRate />
    </div>
  )
}

type OverlayProps = { session: Session, project: Opened, onLeave: () => void }

function Overlays({ session, project, onLeave }: OverlayProps) {
  const state = useStore(session.store)
  const [showingHistory, showHistory] = useState(false)

  const planning = state.mode === 'edit' && !state.preview
  const viewing = state.mode === 'view'

  useShortcuts(session, showingHistory, showHistory)

  return (
    <div className={`overlays ${state.placing ? 'placing' : ''} ${planning ? 'planning' : ''} ${viewing ? 'walking' : ''} ${state.building ? 'building' : ''}`}>
      {planning && <Guides session={session} />}
      {planning && <Crosshair session={session} />}
      <Pins session={session} state={state} />
      <ProjectBar name={project.name} state={state} onLeave={onLeave} />
      {state.preview ? <PreviewBanner session={session} snapshot={state.preview} /> : <ModeSwitch session={session} state={state} />}
      {!state.preview && <ViewBar session={session} state={state} />}
      {(viewing || state.inside) && <Height session={session} />}
      {viewing && <Walking />}
      {!state.preview && <Details session={session} state={state} />}
      {!state.preview && <Sidebar session={session} state={state} name={project.name} showingHistory={showingHistory} toggleHistory={() => showHistory(!showingHistory)} />}
      {state.error && <ErrorSheet error={state.error} hasModel={Boolean(state.updatedAt)} />}
      {state.placing && <div className="placing-hint glass">Click where the to-do goes <kbd>Esc</kbd></div>}
      {showingHistory && <HistoryPanel session={session} state={state} onClose={() => showHistory(false)} />}
      {!state.updatedAt && !state.error && <div className="model-loading">Loading the model…</div>}
    </div>
  )
}
