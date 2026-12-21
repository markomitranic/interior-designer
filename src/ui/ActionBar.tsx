import { Camera, CircleHelp, History, LoaderCircle, MessageSquarePlus } from 'lucide-react'
import { useState } from 'react'
import type { Session, SessionState } from '../session/session'
import { toast } from './toast'
import type { Panel } from './Workspace'
import './ActionBar.css'

type Props = {
  session: Session
  state: SessionState
  name: string
  panel: Panel
  toggle: (panel: Panel) => void
}

export function ActionBar({ session, state, name, panel, toggle }: Props) {
  const [rendering, setRendering] = useState(false)

  async function screenshot() {
    setRendering(true)

    try {
      const blob = await session.viewer.screenshot()
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      link.download = `${name} ${new Date().toISOString().slice(0, 16).replace('T', ' ').replace(':', '.')}.png`
      link.click()
      URL.revokeObjectURL(link.href)
      toast('Picture saved to your downloads')
    } catch (error) {
      toast(`Couldn’t render the picture: ${(error as Error).message}`, true)
    } finally {
      setRendering(false)
    }
  }

  return (
    <nav className="action-bar glass" aria-label="Tools">
      <button className="icon-button" aria-pressed={state.placing} onClick={state.placing ? session.cancelNote : session.startNote} data-tip="Pin a note  N" data-tip-side="left" aria-label="Pin a note">
        <MessageSquarePlus size={18} />
      </button>
      <button className="icon-button" aria-pressed={panel === 'history'} onClick={() => toggle('history')} data-tip="History  H" data-tip-side="left" aria-label="History">
        <History size={18} />
        {state.history.length > 0 && <span className="count">{state.history.length}</span>}
      </button>
      <button className="icon-button" onClick={screenshot} disabled={!state.updatedAt || rendering} aria-busy={rendering} data-tip={rendering ? 'Rendering the picture…' : 'Save a picture'} data-tip-side="left" aria-label="Save a picture">
        {rendering ? <LoaderCircle size={18} className="spinning" /> : <Camera size={18} />}
      </button>
      <button className="icon-button" aria-pressed={panel === 'help'} onClick={() => toggle('help')} data-tip="How it works  ?" data-tip-side="left" aria-label="How it works">
        <CircleHelp size={18} />
      </button>
    </nav>
  )
}
