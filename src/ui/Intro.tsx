import { FolderPlus, X } from 'lucide-react'
import { useState } from 'react'
import { setup } from './steps'
import { useEscape } from './useEscape'
import './Dialog.css'
import './Intro.css'

type Props = { onChoose: () => void, onClose: () => void }

export function Intro({ onChoose, onClose }: Props) {
  const [index, setIndex] = useState(0)
  const step = setup[index]
  const last = index === setup.length - 1

  useEscape(onClose)

  return (
    <div className="dialog-backdrop" onPointerDown={event => event.target === event.currentTarget && onClose()}>
      <div className="dialog intro" role="dialog" aria-modal="true" aria-labelledby="intro-title">
        <button className="icon-button small intro-close" onClick={onClose} aria-label="Close">
          <X size={15} />
        </button>

        <div className="step-picture" key={index}>{step.picture}</div>

        <div className="intro-text" aria-live="polite">
          <h2 id="intro-title"><span className="plate" aria-hidden="true">{index + 1}</span>{step.title}</h2>
          <p className="dialog-body">{step.text}</p>
          {step.more}
        </div>

        <div className="dialog-actions">
          <span className="intro-count">{index + 1} of {setup.length}</span>
          {index === 0
            ? <button className="button secondary" onClick={onChoose}>Skip</button>
            : <button className="button secondary" onClick={() => setIndex(index - 1)}>Back</button>}
          <button className="button primary" onClick={last ? onChoose : () => setIndex(index + 1)} autoFocus>
            {last && <FolderPlus size={17} />}
            {last ? 'Choose a folder' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  )
}
