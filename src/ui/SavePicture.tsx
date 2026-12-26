import { Camera, Copy, Download, X, Zap } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { Session } from '../session/session'
import type { TraceProgress } from '../viewer/trace'
import { MakePhoto, PictureToPhoto } from './MakePhoto'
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

const RENDERS = false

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

export function usePicture(session: Session, name: string) {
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
      if (controller.signal.aborted) return
      setJob(null)
      toast(`Couldn’t render the picture: ${(error as Error).message}`, { failed: true })
    }
  }

  async function snap() {
    try {
      download(await session.viewer.snapshot(), fileName(name))
      toast('Snapshot saved to your downloads')
    } catch (error) {
      toast(`Couldn’t take the snapshot: ${(error as Error).message}`, { failed: true })
    }
  }

  function drop() {
    job?.controller.abort()
    setJob(null)
  }

  return { job, render, snap, drop }
}

export function PictureButtons({ onRender, onSnap, disabled, autoFocus }: { onRender: () => void, onSnap: () => void, disabled?: boolean, autoFocus?: boolean }) {
  return (
    <div className="save-picture">
      {RENDERS && (
        <button className="button primary" onClick={onRender} disabled={disabled} title="Real light and reflections, takes under a minute">
          <Camera size={18} />
          Render
        </button>
      )}
      <button className="button primary" onClick={onSnap} disabled={disabled} autoFocus={autoFocus} title="The view as it is on screen, right away">
        <Zap size={16} />
        Snapshot
      </button>
    </div>
  )
}

export function SavePicture({ session, name, disabled }: Props) {
  const { job, render, snap, drop } = usePicture(session, name)

  return (
    <>
      <PictureButtons onRender={render} onSnap={snap} disabled={disabled || Boolean(job)} />
      {job && <PictureJob job={job} name={name} onClose={drop} onCancel={drop} />}
    </>
  )
}

type CurtainProps = { title: string, aspect: number, picture: ReactNode, beside?: ReactNode, side: ReactNode, onClose: () => void, onEscape: () => void, children?: ReactNode }

export function Curtain({ title, aspect, picture, beside, side, onClose, onEscape, children }: CurtainProps) {
  useEscape(onEscape)

  return createPortal(
    <div className="curtain">
      <div className="curtain-card" role="dialog" aria-modal="true" aria-labelledby="curtain-title">
        <div>
          <div className="curtain-picture" style={{ aspectRatio: aspect }}>{picture}</div>
          <header>
            <h2 id="curtain-title">{title}</h2>
            {beside}
          </header>
          {children}
        </div>
        {side}
        <button className="icon-button small curtain-close" onClick={onClose} aria-label="Close"><X size={16} /></button>
      </div>
    </div>,
    document.body,
  )
}

export function PictureJob({ job, name, onClose, onCancel }: { job: Job, name: string, onClose: () => void, onCancel: () => void }) {
  const { canvas, picture } = job
  const print = <div className={`curtain-print ${picture ? '' : 'developing'}`} ref={node => { node?.replaceChildren(canvas) }} />
  const aspect = canvas.height ? canvas.width / canvas.height : innerWidth / innerHeight

  if (picture) {
    const keep = (
      <div className="curtain-keep">
        <button className="button primary small" onClick={() => copy(canvas)}><Copy size={14} />Copy picture</button>
        <button className="button secondary small" onClick={() => download(picture, fileName(name))}><Download size={14} />Download</button>
      </div>
    )
    return <Curtain title="Your picture is ready" aspect={aspect} picture={print} beside={keep} side={<MakePhoto />} onClose={onClose} onEscape={onClose} />
  }

  return (
    <Curtain title="Rendering your picture" aspect={aspect} picture={print} beside={<span className="curtain-eta">{eta(job)}</span>} side={<PictureToPhoto />} onClose={onClose} onEscape={onCancel}>
      <div className="curtain-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(job.progress * 100)}>
        <span style={{ transform: `scaleX(${job.progress})` }} />
      </div>
      <footer>
        <span className="curtain-stage">{STAGES[job.stage].label}</span>
        <button className="button quiet" onClick={onCancel}>Cancel <kbd>Esc</kbd></button>
      </footer>
    </Curtain>
  )
}

function eta({ stage, secondsLeft }: Job) {
  if (stage === 'denoising') return 'Almost done'
  if (secondsLeft === null) return 'Under a minute'
  if (secondsLeft < 5) return 'A few seconds left'
  if (secondsLeft >= 90) return `About ${Math.round(secondsLeft / 60)} minutes left`
  return `About ${Math.ceil(secondsLeft / 5) * 5} seconds left`
}
