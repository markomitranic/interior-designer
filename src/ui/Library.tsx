import { ChevronDown, Plus, Search, X } from 'lucide-react'
import { useEffect, useRef, useState, type PointerEvent as Press } from 'react'
import { createPortal } from 'react-dom'
import type { Session, SessionState } from '../session/session'
import { photoAt } from '../studio/ikea'
import type { Item } from '../viewer/viewer'
import { PanelTitle } from './About'
import { Composer } from './Composer'
import { IkeaRequests, IkeaResults, PickedProduct } from './Ikea'
import { Portrait } from './Portrait'
import { toast } from './toast'
import './Library.css'

const DRAG_START = 4

const uses = [
  { use: 'all', label: 'All' },
  { use: 'used', label: 'Used' },
  { use: 'unused', label: 'Unused' },
] as const

type Use = typeof uses[number]['use']

const isUsed = ({ standing }: Item) => standing > 0

const categoryOf = ({ about }: Item) => about.kind ?? 'Everything else'

const categoriesOf = (items: Item[]) =>
  [...new Set(items.map(categoryOf))].sort((a, b) => Number(a === 'Everything else') - Number(b === 'Everything else') || a.localeCompare(b))

const matches = ({ name, about }: Item, query: string) =>
  [name, about.kind, about.note, ...about.facts.flat()].some(text => text?.toLowerCase().includes(query.trim().toLowerCase()))

export function Library({ session, state }: { session: Session, state: SessionState }) {
  const [query, setQuery] = useState('')
  const [asked, setAsked] = useState('')
  const [use, setUse] = useState<Use>('all')
  const [category, setCategory] = useState('')
  const [closed, setClosed] = useState<string[]>([])
  const [carried, setCarried] = useState<string | null>(null)
  const list = useRef<HTMLDivElement>(null)
  const { items, item, sidebarOpen: open, talk } = state
  const words = query.trim()
  const picked = talk.at === 'product' ? talk.product : null
  const categories = categoriesOf(items)
  const inReach = items.filter(candidate => matches(candidate, query) && (!category || categoryOf(candidate) === category))
  const found = inReach.filter(candidate => use === 'all' || isUsed(candidate) === (use === 'used'))

  useEffect(() => {
    const shown = items.find(({ name }) => name === item)
    if (!shown) return

    if (!inReach.includes(shown)) {
      setQuery('')
      setCategory('')
    }
    setClosed(closed => closed.filter(title => title !== categoryOf(shown)))
    const frame = requestAnimationFrame(() => list.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' }))
    return () => cancelAnimationFrame(frame)
  }, [item, open])

  useEffect(() => { list.current?.scrollTo(0, 0) }, [query, use, category])

  const toggle = (title: string) => setClosed(closed.includes(title) ? closed.filter(other => other !== title) : [...closed, title])

  function search(query: string) {
    setQuery(query)
    setClosed([])
  }

  function pickCategory(category: string) {
    setCategory(category)
    setClosed([])
  }

  function showEverything() {
    search('')
    setCategory('')
    setUse('all')
  }

  function sent() {
    showEverything()
    toast('Sent to your AI', { action: { label: 'Open', run: () => session.setPanel('todo') } })
  }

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
        <PanelTitle title="Library" topic="library" />
        <label className="library-search">
          <Search size={14} />
          <input value={query} onChange={event => search(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') setAsked(words) }} placeholder="Find a piece" aria-label="Find a piece" />
        </label>
        <button className="icon-button small" onClick={() => session.askFor({ at: 'piece' })} data-tip="Ask your AI for a new piece" data-tip-side="end" aria-label="Ask your AI for a new piece"><Plus size={16} /></button>
      </header>

      {items.length > 0 && (
        <div className="library-filters">
          <div className="segmented" role="group" aria-label="Use">
            {uses.map(({ use: value, label }) => (
              <button key={value} aria-pressed={use === value} onClick={() => setUse(value)}>{label}</button>
            ))}
          </div>
          {categories.length > 1 && (
            <label className="library-category">
              <select value={category} onChange={event => { pickCategory(event.target.value); event.target.blur() }} aria-label="Category">
                <option value="">All categories</option>
                {categories.map(title => <option key={title}>{title}</option>)}
              </select>
              <ChevronDown size={14} />
            </label>
          )}
        </div>
      )}

      <div ref={list} className="library-list" data-testid="library">
        {!category && use !== 'used' && <IkeaRequests session={session} state={state} words={words} />}
        {categoriesOf(found).map(title => {
          const pieces = found.filter(candidate => categoryOf(candidate) === title)
          const expanded = !closed.includes(title)

          return (
            <section key={title} aria-label={title}>
              <h3>
                <button aria-expanded={expanded} onClick={() => toggle(title)}>
                  <ChevronDown size={14} />
                  {title}
                  <span>{pieces.length}</span>
                </button>
              </h3>
              <ul hidden={!expanded}>
                {pieces.map(({ name, standing }) => (
                  <li key={name}>
                    <button
                      className={`library-item ${standing ? 'used' : ''}`}
                      aria-pressed={item === name}
                      title={`${name}\n${standing ? 'In the model' : 'Not in the model'}`}
                      onPointerDown={event => press(event, name)}
                      onClick={() => session.showItem(name)}
                    >
                      <Portrait session={session} name={name} version={state.updatedAt} />
                      <span className="library-name">{name}</span>
                      {standing > 1 && <span className="plate library-count">{standing}×</span>}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
        {!items.length && <p>Nothing here yet. Ask your AI to add furniture, and drag it into the model from here.</p>}
        {items.length > 0 && !found.length && <p>No piece matches. <button onClick={showEverything}>Show everything</button></p>}
        {words && <IkeaResults session={session} words={words} asked={asked === words} picked={picked} onAsk={() => setAsked(words)} />}
      </div>

      {picked && (
        <div className="library-composer">
          <Composer
            session={session}
            state={state}
            about={<><PickedProduct product={picked} photo={photoAt(picked, 's3')} /><button type="button" onClick={session.closeTodo} aria-label="Not this product"><X size={12} /></button></>}
            placeholder="Where should it go? Another colour?"
            onSent={sent}
            onCancel={session.closeTodo}
          />
        </div>
      )}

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

  return <div ref={element} className="library-carried"><Portrait session={session} name={name} version={version} /></div>
}
