import { Check, LoaderCircle } from 'lucide-react'
import type { ReactNode } from 'react'
import { settlingName, type Session, type SessionState } from '../session/session'
import type { Todo } from '../studio/todos'
import type { Choices, Decision } from '../viewer/viewer'
import { Composer } from './Composer'
import { summary } from './Thread'
import { toast } from './toast'
import './AnswerBox.css'

export const askedIn = ({ messages }: Todo) => summary(messages.findLast(({ author }) => author === 'you') ?? messages[0])

const letter = (index: number) => String.fromCharCode(65 + index)

function keptIn(decisions: Decision[], choices: Choices) {
  const [only, another] = decisions
  return another ? 'your picks' : only && choices[only.name]
}

export async function settle(session: Session, todo: Todo | null, decisions: Decision[]) {
  const kept = keptIn(decisions, session.store.get().choices)
  const { problem, undo } = await session.settle(todo?.id ?? null, decisions)
  if (problem) return toast(problem, { failed: true })

  const reopen = async () => {
    const problem = await undo()
    if (problem) toast(problem, { failed: true })
  }
  toast(kept ? `Kept ${kept}` : 'Marked as done', { action: { label: 'Undo', run: reopen } })
}

type Props = { session: Session, state: SessionState, todo: Todo | null, decisions: Decision[] }

export const isSettling = ({ settling }: SessionState, todo: Todo | null, decisions: Decision[]) => settling.includes(settlingName(todo?.id ?? null, decisions))

export function SettleButton({ session, state, todo, decisions }: Props) {
  const saving = isSettling(state, todo, decisions)
  const kept = keptIn(decisions, state.choices)

  return (
    <button type="button" className="button primary small settle" disabled={saving} onClick={() => settle(session, todo, decisions)}>
      {saving ? <LoaderCircle className="saving" size={14} strokeWidth={2.5} /> : <Check size={14} strokeWidth={2.5} />}
      <span>{saving ? 'Saving…' : kept ? `Keep ${kept}` : 'Mark as done'}</span>
    </button>
  )
}

export function AnswerBox({ close, demo, ...props }: Props & { close?: ReactNode, demo: boolean }) {
  const { session, state, todo, decisions } = props
  const [only, another] = decisions
  const replying = close && todo && <><span>Replying to “{askedIn(todo)}”</span>{close}</>
  if (todo && todo.state !== 'answered') return <Composer session={session} state={state} about={replying} placeholder="Add something…" onCancel={session.closeTodo} />

  const about = only && !another ? <><strong>{only.name}</strong>{close}</> : replying
  const options = only && (
    <div className="choices">
      {decisions.map(decision => <Options key={decision.name} session={session} state={state} decision={decision} named={Boolean(another)} />)}
    </div>
  )
  const finish = <SettleButton {...props} />

  if (demo) return (
    <section className="composer" aria-label="Your answer">
      {about && <span className="composer-about">{about}</span>}
      {options}
      <p>Save the demo to write to your AI instead.</p>
      <footer>{finish}</footer>
    </section>
  )

  return (
    <Composer
      session={session}
      state={state}
      about={about}
      options={options}
      finish={finish}
      placeholder={only ? 'Or write something else…' : 'Reply…'}
      onCancel={session.closeTodo}
    />
  )
}

function Options({ session, state: { choices }, decision: { name, options }, named }: { session: Session, state: SessionState, decision: Decision, named: boolean }) {
  return (
    <div className="options" role="group" aria-label={name}>
      {named && <h4>{name}</h4>}
      {options.map((option, index) => (
        <button
          key={option}
          type="button"
          className="option"
          aria-pressed={choices[name] === option}
          onPointerEnter={() => session.tryOption(name, option)}
          onPointerLeave={() => session.tryOption(name, null)}
          onFocus={() => session.tryOption(name, option)}
          onBlur={() => session.tryOption(name, null)}
          onClick={() => session.choose(name, option)}
        >
          <span className="swatch" aria-hidden="true">{letter(index)}</span>
          <span className="option-name">{option}</span>
        </button>
      ))}
    </div>
  )
}
