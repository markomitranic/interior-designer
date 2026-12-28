import { useEffect, useRef, useState } from 'react'
import type { Opened } from '../folder/projects'
import { activeTool, createSession, isWritingInModel, type Session } from '../session/session'
import { useStore } from '../session/store'
import { AppBanner } from './AppBanner'
import { Brush } from './Brush'
import { Compass } from './Compass'
import { Clashes, Crosshair, Guides } from './Arranging'
import { Details } from './Details'
import { Drawing } from './Drawing'
import { DemoNotice, useSaveDemo } from './SaveDemo'
import { EditingBanner } from './EditingBanner'
import { ErrorSheet } from './ErrorSheet'
import { FrameRate } from './FrameRate'
import { Height } from './Height'
import { ModeSwitch } from './ModeSwitch'
import { MovingHint } from './MovingHint'
import { Pins, TodoHere } from './Pins'
import { ProjectBar } from './ProjectBar'
import { Ruler } from './Ruler'
import { Sidebar } from './Sidebar'
import { useShortcuts } from './shortcuts'
import { TakePicture } from './TakePicture'
import { Tapes } from './Tapes'
import { Toolbar } from './Toolbar'
import { useAnswers } from './Todos'
import { useDrops } from './useDrops'
import { ViewBar } from './ViewBar'
import { Walking } from './Walking'
import { You } from './You'
import { Zoom } from './Zoom'
import './Workspace.css'

type Props = { project: Opened, onOpen: (opened: Opened) => void, onLeave: () => void }

export function Workspace({ project, onOpen, onLeave }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [session, setSession] = useState<Session | null>(null)

  useEffect(() => {
    const created = createSession(project, canvas.current!)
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
      {session && <Overlays session={session} project={project} onOpen={onOpen} onLeave={onLeave} />}
      {session && <FrameRate session={session} />}
    </div>
  )
}

type OverlayProps = Props & { session: Session }

function Overlays({ session, project, onOpen, onLeave }: OverlayProps) {
  const state = useStore(session.store)

  const planning = state.mode === 'edit'
  const tool = planning ? activeTool(state) : 'none'
  const viewing = state.mode === 'view'
  const placing = state.talk.at === 'placing'

  useShortcuts(session)
  useAnswers(session, state)
  const dropping = useDrops(session)
  const saving = useSaveDemo(session, project, onOpen)

  return (
    <div className={`overlays tool-${tool} ${tool === 'measure' && state.ruler?.from ? 'stretching' : ''} ${viewing ? 'walking' : ''} ${state.building ? 'building' : ''} ${state.drawing ? 'drawing' : ''}`}>
      {planning && <Guides session={session} writing={isWritingInModel(state)} />}
      {planning && <Clashes session={session} />}
      {planning && !state.wantFlat && state.updatedAt && <You session={session} />}
      <TodoHere session={session} state={state} />
      {state.drawing && <Drawing session={session} />}
      <Pins session={session} state={state} demo={project.demo} />
      <ProjectBar session={session} state={state} name={project.name} demo={project.demo} onLeave={onLeave} />
      <Toolbar session={session} state={state} />
      <ModeSwitch session={session} state={state} />
      {planning && <Tapes session={session} state={state} />}
      {state.ruler && <Ruler session={session} ruler={state.ruler} />}
      {state.brush && <Brush session={session} state={state} brush={state.brush} />}
      <ViewBar session={session} state={state} />
      {state.flat && state.place && <Compass session={session} north={state.place.north} />}
      {!state.flat && <Height session={session} />}
      {planning && <Zoom session={session} flat={state.flat} />}
      {viewing && <Walking />}
      {state.framing && <TakePicture session={session} state={state} name={project.name} />}
      {planning && state.updatedAt && <MovingHint writing={isWritingInModel(state)} flat={state.wantFlat} />}
      <Details session={session} state={state} />
      <Sidebar session={session} state={state} name={project.name} demo={project.demo} />
      {project.demo && <DemoNotice changed={state.changed} saving={saving} />}
      {!project.demo && planning && !placing && <AppBanner session={session} />}
      <EditingBanner isEditing={state.isEditing} />
      {state.error && !state.isEditing && <ErrorSheet error={state.error} hasModel={Boolean(state.updatedAt)} />}
      {placing && <div className="placing-hint glass">Click where the to-do goes <kbd>Esc</kbd></div>}
      {dropping && !project.demo && <div className="drop-hint">Drop it to send it to your AI</div>}
      {!state.updatedAt && !state.error && <div className="model-loading">Loading the model…</div>}
      {planning && <Crosshair session={session} />}
    </div>
  )
}
