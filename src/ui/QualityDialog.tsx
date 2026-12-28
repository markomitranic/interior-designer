import { X } from 'lucide-react'
import type { Level } from '../viewer/viewer'
import { Slider, type Mark } from './Slider'
import { useEscape } from './useEscape'
import './QualityDialog.css'

const levels: Mark[] = [
  { at: 1, name: 'Minimal' },
  { at: 2, name: 'Balanced' },
  { at: 3, name: 'Advanced' },
]

const changes: Record<Level, string> = {
  1: 'Compared with Balanced: jagged edges, no shadows, and mirrors that are always blurred.',
  2: 'Compared with Advanced: a softer picture when you stand still, slightly rougher edges and shadows in corners and under furniture, and less sharp mirrors that blur while you move.',
  3: 'Everything on: the sharpest picture when you stand still, the smoothest edges, sunlight that casts shadows, soft shadows in corners and under furniture, and mirrors that show the room.',
}

type Props = {
  level: Level
  average: number | null
  chosen: boolean
  onChoose: (level: Level | null) => void
  onClose: () => void
}

export function QualityDialog({ level, average, chosen, onChoose, onClose }: Props) {
  useEscape(onClose)

  return (
    <section className="quality" role="dialog" aria-label="Quality">
      <button className="icon-button small quality-close" onClick={onClose} aria-label="Close"><X size={15} /></button>
      <Slider label="Quality" value={level} shown={`lv${level}`} min={1} max={3} step={1} marks={levels} nameAll onInput={next => onChoose(next as Level)} />
      <p aria-live="polite">{changes[level]}</p>
      <div className="quality-choice">
        {chosen
          ? <>Stays like this until you change it. <button onClick={() => onChoose(null)}>Choose for me</button></>
          : <>
              <div className="quality-average"><span>Average of the last 20 seconds</span><output>{average ?? 'walk around'}</output></div>
              Checked after every 20 seconds of moving: below 30 FPS it goes a level down, otherwise a level up.
            </>}
      </div>
    </section>
  )
}
