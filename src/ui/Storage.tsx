import { Search } from 'lucide-react'
import { useEffect, useRef, useState, type PointerEvent as Press } from 'react'
import { createPortal } from 'react-dom'
import type { Session, SessionState } from '../session/session'
import type { Item } from '../viewer/viewer'
import { Details } from './Details'
import { Portrait } from './Portrait'
import './Storage.css'

const DRAG_START = 4
const SEARCHABLE = 9

const matches = ({ name, about }: Item, query: string) =>
  [name, about.kind, about.note, ...about.facts.flat()].some(text => text?.toLowerCase().includes(query.trim().toLowerCase()))

function sectionsOf(items: Item[]) {
  const stored = items.filter(({ stowed }) => stowed)
  const home = items.filter(({ stowed }) => !stowed)
  const kinds = [...new Set(home.map(({ about }) => about.kind))].sort((a, b) => a === null ? 1 : b === null ? -1 : a.localeCompare(b))

  return [
    { title: 'In storage', items: stored },
    ...kinds.map(kind => ({ title: kind ?? (kinds.length > 1 ? 'Everything else' : 'In the model'), items: home.filter(({ about }) => about.kind === kind) })),
  ]
}

export function Storage({ session, state }: { session: Session, state: SessionState }) {
  const [query, setQuery] = useState('')
  const [carried, setCarried] = useState<string | null>(null)
  const list = useRef<HTMLDivElement>(null)
  const { items, item, sidebarOpen: open } = state
  const found = items.filter(candidate => matches(candidate, query))
  const shown = items.find(({ name }) => name === item)

  useEffect(() => {
    if (item && !found.some(({ name }) => name === item)) setQuery('')
    const frame = requestAnimationFrame(() => list.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
    return () => cancelAnimationFrame(frame)
  }, [item, open, shown?.stowed])

  function press(event: Press, name: string) {
    if (event.button !== 0 || event.pointerType === 'touch') return
    const start = { x: event.clientX, y: event.clientY }

    const move = ({ clientX, clientY }: PointerEvent) => {
      if (Math.hypot(clientX - start.x, clientY - start.y) < DRAG_START) return
      window.removeEventListener('pointermove', move)
      setCarried(name)
      session.carry(name)
    }

    const release = () => {
      window.removeEventListener('pointermove', move)
      setCarried(null)
    }

    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', release, { once: true })
  }

  return (
    <>
      <header>
        <strong>Storage</strong>
        {items.length >= SEARCHABLE && (
          <label className="storage-search">
            <Search size={14} />
            <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Find a piece" aria-label="Find a piece" />
          </label>
        )}
      </header>

      <div ref={list} className="storage-list" data-testid="storage">
        {sectionsOf(found).filter(section => section.items.length || (section.title === 'In storage' && !query)).map(section => (
          <section key={section.title} aria-label={section.title}>
            <h3>{section.title}</h3>
            {!section.items.length && <p>Nothing put away. Stow a piece you’re not using, or ask your AI to add furniture you’re considering.</p>}
            <ul>
              {section.items.map(({ name, standing }) => (
                <li key={name}>
                  <button className="storage-item" aria-pressed={item === name} title={name} onPointerDown={event => press(event, name)} onClick={() => session.showItem(name)}>
                    <Portrait session={session} name={name} version={state.updatedAt} />
                    <span className="storage-name">{name}</span>
                    {standing > 1 && <span className="storage-count">{standing}×</span>}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {query && !found.length && <p>No piece matches “{query}”.</p>}
      </div>

      <Details session={session} state={state} />

      {carried && createPortal(<Carried session={session} name={carried} version={state.updatedAt} />, document.body)}
    </>
  )
}

function Carried({ session, name, version }: { session: Session, name: string, version: number | null }) {
  const element = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const follow = ({ clientX, clientY, target }: PointerEvent) => {
      element.current?.style.setProperty('transform', `translate3d(${clientX}px, ${clientY}px, 0) translate(-50%, -50%)`)
      element.current?.classList.toggle('shown', !(target instanceof HTMLCanvasElement))
    }

    window.addEventListener('pointermove', follow)
    return () => window.removeEventListener('pointermove', follow)
  }, [])

  return <div ref={element} className="storage-carried"><Portrait session={session} name={name} version={version} /></div>
}
