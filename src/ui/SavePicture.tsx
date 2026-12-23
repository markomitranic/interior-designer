import { Camera, Copy, Download, Zap } from 'lucide-react'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import type { Session } from '../session/session'
import type { TraceProgress } from '../viewer/trace'
import { MakePhoto } from './MakePhoto'
import { toast } from './toast'
import { useEscape } from './useEscape'
import './SavePicture.css'

type Stage = TraceProgress['stage']

type Job = {
  canvas: HTMLCanvasElement
  controller: AbortController
  stage: Stage
  progress: number
  secondsLeft: number | null
  picture: Blob | null
}

type Props = { session: Session, name: string, disabled: boolean }

const STAGES: Record<Stage, { label: string, from: number, to: number }> = {
  building: { label: 'Preparing the scene, the window may pause for a moment', from: 0, to: 0.06 },
  compiling: { label: 'Warming up the graphics card', from: 0.06, to: 0.08 },
  rendering: { label: 'Tracing the light', from: 0.08, to: 0.98 },
  denoising: { label: 'Smoothing out the grain', from: 0.98, to: 1 },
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

async function copy(canvas: HTMLCanvasElement) {
  const png = new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('the picture is empty')), 'image/png'))
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })])
    toast('Picture copied. Paste it in your AI')
  } catch (error) {
    toast(`Couldn’t copy the picture: ${(error as Error).message}`, { failed: true })
  }
}

export function SavePicture({ session, name, disabled }: Props) {
  const [job, setJob] = useState<Job | null>(null)

  async function render() {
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

    setJob({ canvas, controller, stage: 'building', progress: 0, secondsLeft: null, picture: null })

    try {
      const picture = await session.viewer.screenshot({ canvas, onProgress, signal: controller.signal })
      setJob(current => current?.canvas === canvas ? { ...current, picture } : current)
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
        <button className="button primary" onClick={render} disabled={disabled || Boolean(job)} title="Real light and reflections, takes under a minute">
          <Camera size={18} />
          Render
        </button>
        <button className="button primary" onClick={snap} disabled={disabled || Boolean(job)} title="The view as it is on screen, right away">
          <Zap size={16} />
          Snapshot
        </button>
      </div>
      {job && createPortal(<Curtain job={job} name={name} onClose={() => job.picture ? setJob(null) : job.controller.abort()} />, document.body)}
    </>
  )
}

function Curtain({ job, name, onClose }: { job: Job, name: string, onClose: () => void }) {
  const { canvas, picture } = job

  useEscape(onClose)

  return (
    <div className="curtain">
      <div className={`curtain-card ${picture ? 'ready' : ''}`} role="dialog" aria-modal="true" aria-labelledby="curtain-title">
        <div className="curtain-picture" style={{ aspectRatio: `${canvas.width || innerWidth} / ${canvas.height || innerHeight}` }} ref={node => { node?.replaceChildren(canvas) }} />

        <header>
          <h2 id="curtain-title">{picture ? 'Your picture is ready' : 'Rendering your picture'}</h2>
          {picture ? (
            <div className="curtain-keep">
              <button className="button primary small" onClick={() => copy(canvas)}><Copy size={14} />Copy picture</button>
              <button className="button secondary small" onClick={() => download(picture, fileName(name))}><Download size={14} />Download</button>
            </div>
          ) : <span className="curtain-eta">{eta(job)}</span>}
        </header>

        {picture ? <MakePhoto /> : (
          <div className="curtain-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(job.progress * 100)}>
            <span style={{ transform: `scaleX(${job.progress})` }} />
          </div>
        )}

        <footer>
          {!picture && <span className="curtain-stage">{STAGES[job.stage].label}</span>}
          <button className="button quiet" onClick={onClose}>{picture ? 'Close' : 'Cancel'} <kbd>Esc</kbd></button>
        </footer>
      </div>
    </div>
  )
}

function eta({ stage, secondsLeft }: Job) {
  if (stage === 'denoising') return 'Almost done'
  if (secondsLeft === null) return 'Under a minute'
  if (secondsLeft < 5) return 'A few seconds left'
  if (secondsLeft >= 90) return `About ${Math.round(secondsLeft / 60)} minutes left`
  return `About ${Math.ceil(secondsLeft / 5) * 5} seconds left`
}
