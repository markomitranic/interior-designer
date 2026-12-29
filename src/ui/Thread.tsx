import { FileText } from 'lucide-react'
import type { Session } from '../session/session'
import type { Message, Todo } from '../studio/todos'
import { ago } from './time'
import { useSentFile } from './useSentFile'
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

export function Thread({ session, todo }: { session: Session, todo: Todo }) {
  return (
    <div className="thread">
      <ol aria-label="Messages">
        {todo.messages.map((message, index) => (
          <li key={message.file} className={message.author}>
            <Bubble session={session} todo={todo.id} message={message} />
            <small>
              {message.author === 'ai' && 'Your AI · '}
              {ago(message.sentAt)}
              {todo.state === 'waiting' && index === todo.messages.length - 1 && ' · Waiting'}
            </small>
          </li>
        ))}
        {todo.state === 'working' && <li className="ai thinking" role="status"><p>{todo.doing || 'Working on it'}<i /><i /><i /></p></li>}
      </ol>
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
  const url = useSentFile(session, todo, name)
  if (!url) return <span className="thread-file" title={label}><FileText size={15} />{label}</span>

  return (
    <a className="thread-picture" href={url} target="_blank" rel="noreferrer" title={label}>
      <img src={url} alt={label} draggable={false} />
    </a>
  )
}
