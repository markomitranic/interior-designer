import { Mouse } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type InputHTMLAttributes, type PointerEvent, type ReactNode, type WheelEvent } from 'react'
import './Wheel.css'

const RADIUS = 136
const EDGE = 1.45
const NEAR = 18
const SHOWS_ITSELF_MS = 1400

export type Mark = { key: string, up: number, kind?: 'stop' | 'eye', engraved?: ReactNode }

export type Switch = { hint: string, scroll: 'in' | 'out', go: () => void }

type Props = {
  className: string
  name: string
  other?: Switch
  stirring: boolean
  value: ReactNode
  marks: Mark[]
  onGrab: () => void
  onTurn: (pixels: number) => void
  onLetGo: () => void
  onScroll?: (event: WheelEvent) => void
  input: InputHTMLAttributes<HTMLInputElement>
}

function onTheRing(up: number): CSSProperties | null {
  const angle = up / RADIUS
  if (Math.abs(angle) > EDGE) return null
  return {
    '--near': Math.exp(-((up / NEAR) ** 2)),
    transform: `translateY(${-Math.sin(angle) * RADIUS}px) scaleY(${Math.cos(angle)})`,
    opacity: Math.cos(angle),
  } as CSSProperties
}

export function Wheel({ className, name, other, stirring, value, marks, onGrab, onTurn, onLetGo, onScroll, input }: Props) {
  const [arriving, setArriving] = useState(true)
  const grabbed = useRef(false)
  const shown = marks.flatMap(mark => {
    const style = onTheRing(mark.up)
    return style ? [{ ...mark, style }] : []
  })

  useEffect(() => {
    const rest = setTimeout(() => setArriving(false), SHOWS_ITSELF_MS)
    return () => clearTimeout(rest)
  }, [])

  function grab(event: PointerEvent<HTMLElement>) {
    event.currentTarget.setPointerCapture(event.pointerId)
    grabbed.current = true
    onGrab()
  }

  const turn = ({ movementY }: PointerEvent) => {
    if (grabbed.current && movementY) onTurn(movementY)
  }

  function letGo() {
    grabbed.current = false
    onLetGo()
  }

  return (
    <div className={`wheel ${className}`} data-awake={arriving || stirring || undefined}>
      <div className="wheel-said" onWheel={({ deltaY }) => other && (other.scroll === 'in' ? deltaY < 0 : deltaY > 0) && other.go()}>
        {other
          ? <button className="wheel-name" title={other.hint} onClick={other.go}><Mouse size={15} strokeWidth={2.2} /> {name}</button>
          : <span className="wheel-name">{name}</span>}
        <div className="wheel-value">{value}</div>
      </div>
      <div className="wheel-ring" onPointerDown={grab} onPointerMove={turn} onLostPointerCapture={letGo} onWheel={onScroll}>
        <div className="wheel-engraved">
          {shown.map(({ key, engraved, style }) => engraved && <span key={key} style={style}>{engraved}</span>)}
        </div>
        {shown.map(({ key, kind, style }) => <i key={key} className={kind} style={style} />)}
      </div>
      <input type="range" {...input} />
    </div>
  )
}
