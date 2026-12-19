import { CircleAlert } from 'lucide-react'
import type { ShownError } from '../session/session'
import './ErrorSheet.css'

export function ErrorSheet({ error, hasModel }: { error: ShownError, hasModel: boolean }) {
  const where = error.file ? [error.file, error.line, error.column].filter(Boolean).join(':') : null

  return (
    <aside className="error-sheet glass" role="alert" data-testid="error">
      <header>
        <CircleAlert size={17} />
        <strong>{where ?? 'The model has an error'}</strong>
        <span>{hasModel ? 'Showing the last version that worked' : 'Your AI can see this error too'}</span>
      </header>
      <p>{error.message}</p>
      {error.excerpt && (
        <pre>
          {error.excerpt.map(({ number, text }) => (
            <div key={number} className={number === error.line ? 'marked' : undefined}>
              <span>{number}</span>
              {text || ' '}
            </div>
          ))}
        </pre>
      )}
    </aside>
  )
}
