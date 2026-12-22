import { useEffect, useRef, type CSSProperties } from 'react'
import './Slider.css'

type Props = {
  label: string
  value: number
  shown: string
  min: number
  max: number
  step: number
  onInput: (value: number) => void
  onSettle?: () => void
}

export function Slider({ label, value, shown, min, max, step, onInput, onSettle }: Props) {
  const input = useRef<HTMLInputElement>(null)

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
      <input
        ref={input}
        type="range"
        aria-label={label}
        value={value}
        min={min}
        max={max}
        step={step}
        style={{ '--filled': `${(value - min) / (max - min) * 100}%` } as CSSProperties}
        onChange={event => onInput(event.target.valueAsNumber)}
        onPointerUp={event => event.currentTarget.blur()}
      />
    </label>
  )
}
