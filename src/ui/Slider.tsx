import { useEffect, useId, useRef, type CSSProperties } from 'react'
import './Slider.css'

export type Mark = { at: number, name: string }

type Props = {
  label: string
  value: number
  shown: string
  min: number
  max: number
  step: number
  marks?: Mark[]
  onInput: (value: number) => void
  onSettle?: () => void
}

export function Slider({ label, value, shown, min, max, step, marks, onInput, onSettle }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const list = useId()
  const share = (at: number) => (at - min) / (max - min)
  const reached = marks?.find(({ at }) => at === value)

  useEffect(() => {
    const element = input.current!
    if (!onSettle) return
    element.addEventListener('change', onSettle)
    return () => element.removeEventListener('change', onSettle)
  }, [onSettle])

  return (
    <label className="slider">
      <span>{label}</span>
      <span className="slider-value">{shown}</span>
      {marks?.map(({ at }) => <i key={at} className="slider-mark" style={{ '--share': share(at) } as CSSProperties} />)}
      <input
        ref={input}
        type="range"
        aria-label={label}
        value={value}
        min={min}
        max={max}
        step={step}
        list={marks && list}
        style={{ '--filled': `${share(value) * 100}%` } as CSSProperties}
        onChange={event => onInput(event.target.valueAsNumber)}
        onPointerUp={event => event.currentTarget.blur()}
      />
      {marks && <datalist id={list}>{marks.map(({ at, name }) => <option key={at} value={at} label={name} />)}</datalist>}
      {marks && <output className="slider-reached">{reached && <span style={{ '--share': share(reached.at) } as CSSProperties}>{reached.name}</span>}</output>}
    </label>
  )
}
