import { FileText } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Session, SessionState } from '../session/session'
import type { Message, Todo } from '../studio/todos'
import { Composer } from './Composer'
import { ago } from './time'
import './Thread.css'

const LINK = /!?\[([^\]\n]*)\]\(<?([^)>\n]+)>?\)/g
const WEB = /(https?:\/\/[^\s<>()]*[^\s<>().,!?;:])/
const isWeb = (target: string) => /^https?:\/\//.test(target)

type Linked = { label: string, name: string }

function read(text: string) {
  const files: Linked[] = []
  const words = text.replace(LINK, (_, label: string, target: string) => {
    if (isWeb(target)) return label && label !== target ? `${label} ${target}` : target
    const name = target.split('/').at(-1)!
    files.push({ label: label || name, name })
    return ''
  }).trim()

  return { words, files }
}

export const summary = ({ text }: Message) => {
  const { words, files } = read(text)
  return words || files.map(({ label }) => label).join(', ')
}

export function Thread({ session, state, todo, onClose }: { session: Session, state: SessionState, todo: Todo, onClose: () => void }) {
  const list = useRef<HTMLOListElement>(null)
  const count = todo.messages.length

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight })
  }, [todo.id, count, todo.state])

  return (
    <div className="thread">
      <ol ref={list} aria-label="Messages">
        {todo.messages.map(message => (
          <li key={message.file} className={message.author}>
            <Bubble session={session} todo={todo.id} message={message} />
            <small>{message.author === 'ai' ? 'Your AI · ' : ''}{ago(message.sentAt)}</small>
          </li>
        ))}
        {todo.state === 'working' && <li className="ai thinking" role="status"><p>Working on it<i /><i /><i /></p></li>}
      </ol>

      <Composer session={session} state={state} placeholder={todo.state === 'answered' ? 'Reply…' : 'Add something…'} onCancel={onClose} />
    </div>
  )
}

function Bubble({ session, todo, message }: { session: Session, todo: string, message: Message }) {
  const { words, files } = read(message.text)

  return (
    <>
      {words && <p>{words.split(WEB).map((part, index) => index % 2 ? <a key={index} href={part} target="_blank" rel="noreferrer">{part.replace(/^https?:\/\/(www\.)?/, '')}</a> : part)}</p>}
      {files.map(file => <Sent key={file.name} session={session} todo={todo} file={file} />)}
    </>
  )
}

function Sent({ session, todo, file: { label, name } }: { session: Session, todo: string, file: Linked }) {
  const [url, setUrl] = useState('')

  useEffect(() => {
    let created = ''
    let gone = false

    if (/\.(png|jpe?g|webp|gif|avif)$/i.test(name)) session.fileOf(todo, name).then(file => {
      if (!file || gone) return
      created = URL.createObjectURL(file)
      setUrl(created)
    })

    return () => {
      gone = true
      URL.revokeObjectURL(created)
    }
  }, [session, todo, name])

  if (!url) return <span className="thread-file" title={label}><FileText size={15} />{label}</span>

  return (
    <a className="thread-picture" href={url} target="_blank" rel="noreferrer" title={label}>
      <img src={url} alt={label} draggable={false} onLoad={event => event.currentTarget.closest('ol')?.scrollTo({ top: event.currentTarget.closest('ol')!.scrollHeight })} />
    </a>
  )
}
