import { useEffect, useRef } from 'react'
import type { Field, Fields as FieldList, Props as Values, Value } from '../kit/adjustable'
import type { Session } from '../session/session'
import { Slider } from './Slider'
import { toast } from './toast'
import './Fields.css'

type Props = { session: Session, fields: FieldList, props: Values, disabled: boolean }

const withUnit = (value: Value, unit = '') => `${value}${/^\p{L}/u.test(unit) ? ' ' : ''}${unit}`

export function Fields({ session, fields, props, disabled }: Props) {
  const form = useRef<HTMLFieldSetElement>(null)

  useEffect(() => {
    const element = form.current!
    element.addEventListener('change', session.keepProps)
    return () => element.removeEventListener('change', session.keepProps)
  }, [session])

  const change = (key: string, value: Value) => {
    if (!session.adjust(key, value)) toast(`“${fields[key].label}” didn’t work. Ask your AI to fix it.`, { failed: true })
  }

  const pick = (key: string, value: Value) => {
    change(key, value)
    session.keepProps()
  }

  return (
    <fieldset ref={form} className="fields" disabled={disabled} aria-label="Properties">
      {Object.entries(fields).map(([key, field]) => (
        <Control key={key} field={field} value={props[key]} onInput={value => change(key, value)} onPick={value => pick(key, value)} />
      ))}
    </fieldset>
  )
}

function Control({ field, value, onInput, onPick }: { field: Field, value: Value, onInput: (value: Value) => void, onPick: (value: Value) => void }) {
  const { label } = field

  switch (field.type) {
    case 'range':
      return <Slider label={label} value={Number(value)} shown={withUnit(value, field.unit)} min={field.min} max={field.max} step={field.step ?? 1} onInput={onInput} />
    case 'toggle':
      return (
        <label className="field">
          <span>{label}</span>
          <button className="field-switch" role="switch" aria-checked={value === true} aria-label={label} onClick={() => onPick(!value)} />
        </label>
      )
    case 'select':
      return (
        <div className="field stacked">
          <span>{label}</span>
          <div className="segmented" role="group" aria-label={label}>
            {field.options.map(option => <button key={option} aria-pressed={option === value} onClick={() => onPick(option)}>{option}</button>)}
          </div>
        </div>
      )
    case 'color':
      return (
        <label className="field">
          <span>{label}</span>
          <input type="color" aria-label={label} value={String(value)} onChange={event => onInput(event.target.value)} />
        </label>
      )
    case 'text':
      return (
        <label className="field stacked">
          <span>{label}</span>
          <input type="text" aria-label={label} value={String(value)} onChange={event => onInput(event.target.value)} />
        </label>
      )
  }
}
