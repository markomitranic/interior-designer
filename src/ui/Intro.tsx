import { FolderPlus, X } from 'lucide-react'
import house from './story/house.webp'
import { useEscape } from './useEscape'
import './Dialog.css'
import './Intro.css'

type Props = { onChoose: () => void, onClose: () => void }

export function Intro({ onChoose, onClose }: Props) {
  useEscape(onClose)

  return (
    <div className="dialog-backdrop" onPointerDown={event => event.target === event.currentTarget && onClose()}>
      <div className="dialog intro" role="dialog" aria-modal="true" aria-labelledby="intro-title">
        <button className="icon-button small intro-close" onClick={onClose} aria-label="Close">
          <X size={15} />
        </button>

        <img src={house} alt="The starter room from above, with its front walls cut away" />

        <div className="intro-text">
          <h2 id="intro-title">Pick an empty folder</h2>
          <p className="dialog-body">Your project lives in a folder on your computer. We put a starter room in it, and then help you connect your AI.</p>
          <button className="button primary" onClick={onChoose} autoFocus>
            <FolderPlus size={17} />
            Choose a folder
          </button>
        </div>
      </div>
    </div>
  )
}
