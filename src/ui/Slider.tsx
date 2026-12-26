import { useId, type CSSProperties } from 'react'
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
  nameAll?: boolean
  onInput: (value: number) => void
}

export function Slider({ label, value, shown, min, max, step, marks, nameAll, onInput }: Props) {
  const list = useId()
  const share = (at: number) => (at - min) / (max - min)
  const reached = marks?.find(({ at }) => at === value)

  return (
    <label className="slider">
      <span>{label}</span>
      <span className="slider-value">{shown}</span>
      {marks?.map(({ at }) => <i key={at} className="slider-mark" style={{ '--share': share(at) } as CSSProperties} />)}
      <input
        type="range"
        aria-label={label}
        value={value}
        min={min}
        max={max}
        step={step}
        list={marks && list}
        aria-valuetext={reached?.name}
        style={{ '--filled': `${share(value) * 100}%` } as CSSProperties}
        onChange={event => onInput(event.target.valueAsNumber)}
        onPointerUp={event => event.currentTarget.blur()}
      />
      {marks && <datalist id={list}>{marks.map(({ at, name }) => <option key={at} value={at} label={name} />)}</datalist>}
      {marks && <output className="slider-reached" aria-hidden={nameAll}>{marks.filter(mark => nameAll || mark === reached).map(({ at, name }) => <span key={at} className={at === value ? 'reached' : undefined} style={{ '--share': share(at) } as CSSProperties}>{name}</span>)}</output>}
    </label>
  )
}
