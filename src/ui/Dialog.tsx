import type { ReactNode } from 'react'
import { useEscape } from './useEscape'
import './Dialog.css'

type Props = {
  icon: ReactNode
  title: string
  children: ReactNode
  confirm: string
  onConfirm: () => void
  onCancel: () => void
}

export function Dialog({ icon, title, children, confirm, onConfirm, onCancel }: Props) {
  useEscape(onCancel)

  return (
    <div className="dialog-backdrop" onPointerDown={event => event.target === event.currentTarget && onCancel()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title">
        <div className="dialog-icon">{icon}</div>
        <h2 id="dialog-title">{title}</h2>
        <div className="dialog-body">{children}</div>
        <div className="dialog-actions">
          <button className="button secondary" onClick={onCancel}>Cancel</button>
          <button className="button primary" onClick={onConfirm} autoFocus>{confirm}</button>
        </div>
      </div>
    </div>
  )
}
