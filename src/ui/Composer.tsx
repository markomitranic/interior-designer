import { ArrowUp, Box, FileText, MapPinPlus, Paperclip, Pencil, X } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { attachedIn, canSend, composedIn, type Session, type SessionState } from '../session/session'
import type { Attachment } from '../studio/todos'
import { toast } from './toast'
import './Composer.css'

const MOST_PILLS = 3

const isPicture = (file: File) => /^image\/(png|jpe?g|webp|gif|avif)$/.test(file.type)

type Props = {
  session: Session
  state: SessionState
  placeholder: string
  about?: ReactNode
  options?: ReactNode
  finish?: ReactNode
  onPin?: () => void
  onSent?: () => void
  onCancel: () => void
}

export function Composer({ session, state, placeholder, about, options, finish, onPin, onSent, onCancel }: Props) {
  const box = useRef<HTMLTextAreaElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const { text, attachments } = composedIn(state)
  const objects = attachedIn(state)

  useEffect(() => {
    if (state.updatedAt && !state.drawing && !state.talk.quiet) box.current?.focus({ preventScroll: true })
  }, [state.drawing, state.talk])

  async function send() {
    if (!canSend(state)) return
    const problem = await session.send()
    if (problem) toast(`Couldn’t send it. ${problem}`, { failed: true })
    else onSent?.()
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
      {objects.length > 0 && (
        <ul className="composer-objects" aria-label="Attached objects">
          {objects.slice(0, MOST_PILLS).map(name => (
            <li key={name} title={name}>
              <Box size={13} />
              <span>{name}</span>
              <button type="button" onClick={() => session.detachObject(name)} aria-label={`Leave out ${name}`}><X size={12} /></button>
            </li>
          ))}
          {objects.length > MOST_PILLS && <li title={objects.slice(MOST_PILLS).join(', ')}><span>+{objects.length - MOST_PILLS} more</span></li>}
        </ul>
      )}
      {options}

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
        {finish && !canSend(state) ? finish : (
          <button type="submit" className="composer-send" disabled={!canSend(state)} data-tip="Your AI also gets your view and what you selected" data-tip-side="up-end" aria-label="Send">
            <ArrowUp size={16} strokeWidth={2.4} />
          </button>
        )}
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
