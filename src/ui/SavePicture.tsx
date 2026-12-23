import { Camera, Check, Zap } from 'lucide-react'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import type { Session } from '../session/session'
import type { TraceProgress } from '../viewer/trace'
import { MakePhoto } from './MakePhoto'
import { toast } from './toast'
import { useEscape } from './useEscape'
import './SavePicture.css'

type Stage = TraceProgress['stage'] | 'saved'

type Job = {
  canvas: HTMLCanvasElement
  controller: AbortController
  stage: Stage
  progress: number
  secondsLeft: number | null
}

type Props = { session: Session, name: string, disabled: boolean }

const STAGES: Record<Stage, { label: string, from: number, to: number }> = {
  building: { label: 'Preparing the scene, the window may pause for a moment', from: 0, to: 0.06 },
  compiling: { label: 'Warming up the graphics card', from: 0.06, to: 0.08 },
  rendering: { label: 'Tracing the light', from: 0.08, to: 0.98 },
  denoising: { label: 'Smoothing out the grain', from: 0.98, to: 1 },
  saved: { label: 'Saved to your downloads', from: 1, to: 1 },
}

const DENOISE_SECONDS = 1

function fileName(name: string) {
  return `${name} ${new Date().toLocaleString('sv').replaceAll(':', '.')}.jpg`
}

function download(blob: Blob, name: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = name
  link.click()
  URL.revokeObjectURL(link.href)
}

export function SavePicture({ session, name, disabled }: Props) {
  const [job, setJob] = useState<Job | null>(null)

  async function save() {
    const canvas = document.createElement('canvas')
    const controller = new AbortController()
    let tracingSince = 0

    const update = (stage: Stage, progress: number, secondsLeft: number | null) => setJob(current => {
      if (current?.canvas !== canvas) return current
      if (current.stage === stage && current.progress === progress && current.secondsLeft === secondsLeft) return current
      return { ...current, stage, progress, secondsLeft }
    })

    function onProgress({ stage, progress }: TraceProgress) {
      const { from, to } = STAGES[stage]
      const done = progress ?? 0

      if (stage === 'rendering' && !tracingSince) tracingSince = performance.now()
      const traced = (performance.now() - tracingSince) / 1000
      const secondsLeft = stage === 'rendering' && done > 0.05 ? Math.round(traced * (1 - done) / done + DENOISE_SECONDS) : null

      update(stage, Math.round((from + (to - from) * done) * 100) / 100, secondsLeft)
    }

    setJob({ canvas, controller, stage: 'building', progress: 0, secondsLeft: null })

    try {
      const blob = await session.viewer.screenshot({ canvas, onProgress, signal: controller.signal })
      download(blob, fileName(name))
      update('saved', 1, null)
    } catch (error) {
      setJob(null)
      if (!controller.signal.aborted) toast(`Couldn’t render the picture: ${(error as Error).message}`, { failed: true })
    }
  }

  async function snap() {
    try {
      download(await session.viewer.photograph('view', Infinity, 'image/jpeg'), fileName(name))
      toast('Snapshot saved to your downloads')
    } catch (error) {
      toast(`Couldn’t take the snapshot: ${(error as Error).message}`, { failed: true })
    }
  }

  return (
    <>
      <div className="save-picture">
        <button className="button primary" onClick={save} disabled={disabled || Boolean(job)} title="Real light and reflections, takes under a minute">
          <Camera size={18} />
          Save render
        </button>
        <button className="button primary" onClick={snap} disabled={disabled || Boolean(job)} title="The view as it is on screen, right away">
          <Zap size={16} />
          Snapshot
        </button>
      </div>
      {job && createPortal(<Curtain job={job} onClose={() => job.stage === 'saved' ? setJob(null) : job.controller.abort()} />, document.body)}
    </>
  )
}

function Curtain({ job, onClose }: { job: Job, onClose: () => void }) {
  const saved = job.stage === 'saved'

  useEscape(onClose)

  return (
    <div className="curtain" onPointerDown={event => saved && event.target === event.currentTarget && onClose()}>
      <div className={`curtain-card ${saved ? 'ready' : ''}`} role="dialog" aria-modal="true" aria-labelledby="curtain-title">
        <div className="curtain-picture" style={{ aspectRatio: `${job.canvas.width || innerWidth} / ${job.canvas.height || innerHeight}` }} ref={node => { node?.replaceChildren(job.canvas) }} />

        <header>
          <h2 id="curtain-title">{saved ? 'Your picture is ready' : 'Rendering your picture'}</h2>
          <span className="curtain-eta">{eta(job)}</span>
        </header>

        {saved ? <MakePhoto /> : (
          <div className="curtain-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(job.progress * 100)}>
            <span style={{ transform: `scaleX(${job.progress})` }} />
          </div>
        )}

        <footer>
          <span className={`curtain-stage ${saved ? 'saved' : ''}`}>
            {saved && <Check size={15} strokeWidth={2.5} />}
            {STAGES[job.stage].label}
          </span>
          <button className="button quiet" onClick={onClose}>{saved ? 'Close' : 'Cancel'} <kbd>Esc</kbd></button>
        </footer>
      </div>
    </div>
  )
}

function eta({ stage, secondsLeft }: Job) {
  if (stage === 'saved') return null
  if (stage === 'denoising') return 'Almost done'
  if (secondsLeft === null) return 'Under a minute'
  if (secondsLeft < 5) return 'A few seconds left'
  if (secondsLeft >= 90) return `About ${Math.round(secondsLeft / 60)} minutes left`
  return `About ${Math.ceil(secondsLeft / 5) * 5} seconds left`
}
