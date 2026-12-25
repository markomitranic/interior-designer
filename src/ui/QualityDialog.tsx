import { X } from 'lucide-react'
import type { Session } from '../session/session'
import type { Level } from '../viewer/viewer'
import { Slider, type Mark } from './Slider'
import { useEscape } from './useEscape'
import './QualityDialog.css'

const levels: Mark[] = [
  { at: 1, name: 'Minimal' },
  { at: 2, name: 'Balanced' },
  { at: 3, name: 'Advanced' },
]

const softer = (sharpest: number) => devicePixelRatio > sharpest ? 'a softer picture, ' : ''

const changes: Record<Level, () => string> = {
  1: () => `Compared with Balanced: ${softer(1)}no shadows, and mirrors no longer show the room.`,
  2: () => `Compared with Advanced: ${softer(1.5)}rougher shadows in corners and under furniture, and less sharp mirrors.`,
  3: () => 'Everything on: the sharpest picture, sunlight that casts shadows, soft shadows in corners and under furniture, and mirrors that show the room.',
}

type Props = { session: Session, rate: number, level: Level, onClose: () => void }

export function QualityDialog({ session, rate, level, onClose }: Props) {
  useEscape(onClose)

  return (
    <div className="quality-backdrop" onPointerDown={event => event.target === event.currentTarget && onClose()}>
      <div className="quality" role="dialog" aria-modal="true" aria-labelledby="quality-title">
        <header>
          <h2 id="quality-title">Quality</h2>
          <button className="icon-button small" onClick={onClose} aria-label="Close" autoFocus><X size={15} /></button>
        </header>
        <Slider label="Level" value={level} shown={`${rate} FPS`} min={1} max={3} step={1} marks={levels} nameAll onInput={next => session.setQuality(next as Level)} />
        <p aria-live="polite">{changes[level]()}</p>
        <footer>
          {session.store.get().quality
            ? <>Stays like this until you change it. <button onClick={() => session.setQuality(null)}>Choose for me</button></>
            : 'Chosen for you: it drops a level when moving around stays slow for 10 seconds.'}
        </footer>
      </div>
    </div>
  )
}
