import { ArrowUp, FileText, MapPinPlus, Paperclip, Pencil, X } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { composedIn, type Session, type SessionState } from '../session/session'
import type { Attachment } from '../studio/todos'
import { toast } from './toast'
import './Composer.css'

const isPicture = (file: File) => /^image\/(png|jpe?g|webp|gif|avif)$/.test(file.type)

type Props = {
  session: Session
  state: SessionState
  placeholder: string
  about?: ReactNode
  onPin?: () => void
  onCancel: () => void
}

export function Composer({ session, state, placeholder, about, onPin, onCancel }: Props) {
  const [sending, setSending] = useState(false)
  const box = useRef<HTMLTextAreaElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const { text, attachments } = composedIn(state)
  const empty = !text.trim() && !attachments.length

  useEffect(() => {
    if (!state.drawing) box.current?.focus({ preventScroll: true })
  }, [state.drawing, state.newPiece, state.todo])

  async function send() {
    if (empty || sending) return

    setSending(true)
    const problem = await session.send()
    setSending(false)
    if (problem) toast(`Couldn’t send it. ${problem}`, { failed: true })
  }

  function keys(event: KeyboardEvent) {
    if (event.key === 'Escape') onCancel()
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
    event.preventDefault()
    send()
  }

  return (
    <form className="composer" onSubmit={event => { event.preventDefault(); send() }}>
      {about && <span className="composer-about">{about}</span>}

      {attachments.length > 0 && (
        <ul className="composer-files" aria-label="Attached files">
          {attachments.map((attachment, index) => <Attached key={index} attachment={attachment} onRemove={() => session.detach(attachment)} />)}
        </ul>
      )}

      <textarea ref={box} value={text} onChange={event => session.write(event.target.value)} onKeyDown={keys} placeholder={placeholder} rows={2} />

      <footer>
        <button type="button" className="icon-button small" onClick={() => picker.current?.click()} data-tip="Attach files, or drop them anywhere" data-tip-side="up" aria-label="Attach files">
          <Paperclip size={15} />
        </button>
        <button type="button" className="icon-button small" onClick={() => session.draw(true)} disabled={!state.updatedAt} data-tip="Draw on what you see" data-tip-side="up" aria-label="Draw on what you see">
          <Pencil size={15} />
        </button>
        {onPin && (
          <button type="button" className="icon-button small" onClick={onPin} data-tip="Pin it to a spot  N" data-tip-side="up" aria-label="Pin it to a spot">
            <MapPinPlus size={15} />
          </button>
        )}
        <button type="submit" className="composer-send" disabled={empty || sending} aria-label="Send">
          <ArrowUp size={16} strokeWidth={2.4} />
        </button>
        <input ref={picker} type="file" multiple hidden onChange={event => {
          session.attach([...event.target.files ?? []].map(file => ({ file, label: file.name })))
          event.target.value = ''
        }} />
      </footer>
    </form>
  )
}

function Attached({ attachment: { file, label }, onRemove }: { attachment: Attachment, onRemove: () => void }) {
  const [url, setUrl] = useState('')

  useEffect(() => {
    if (!isPicture(file)) return
    const created = URL.createObjectURL(file)
    setUrl(created)
    return () => URL.revokeObjectURL(created)
  }, [file])

  return (
    <li title={label}>
      {url ? <img src={url} alt={label} /> : <span><FileText size={15} />{label}</span>}
      <button type="button" onClick={onRemove} aria-label={`Remove ${label}`}><X size={11} strokeWidth={3} /></button>
    </li>
  )
}
