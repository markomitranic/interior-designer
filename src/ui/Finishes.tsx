import { Plus, Search } from 'lucide-react'
import { useState } from 'react'
import type { Shelf } from '../kit/finishes'
import type { Session, SessionState } from '../session/session'
import type { Finish } from '../viewer/viewer'
import { PanelTitle } from './About'
import './Library.css'
import './Finishes.css'

const sides = [
  { on: 'walls', label: 'Walls', ask: 'Ask your AI for a new wall finish', original: 'Bring back what the wall had', empty: 'a colour, a wallpaper or tiles' },
  { on: 'floors', label: 'Floors', ask: 'Ask your AI for a new floor', original: 'Bring back the floor that was there', empty: 'wood, tiles or concrete' },
] as const

const kindOf = ({ about }: Finish) => about.kind ?? 'Everything else'

const matches = ({ name, about }: Finish, query: string) =>
  [name, about.kind, about.note, ...about.facts.flat()].some(text => text?.toLowerCase().includes(query.trim().toLowerCase()))

export function Finishes({ session, state }: { session: Session, state: SessionState }) {
  const [on, setOn] = useState<Shelf>(state.brush?.on ?? 'walls')
  const [query, setQuery] = useState('')
  const { finishes, brush } = state
  const side = sides.find(side => side.on === on)!
  const offered = finishes.filter(finish => finish.on === on)
  const found = offered.filter(finish => matches(finish, query))
  const ask = () => session.askFor({ at: 'finish', on })

  function switchTo(next: Shelf) {
    setOn(next)
    if (brush && brush.on !== next) session.pickBrush(brush)
  }

  return (
    <>
      <header>
        <PanelTitle title="Walls & floors" topic="finishes" />
        <button className="icon-button small" onClick={ask} data-tip={side.ask} data-tip-side="end" aria-label={side.ask}><Plus size={16} /></button>
      </header>

      <div className="finishes-filters">
        <div className="segmented" role="group" aria-label="What to paint">
          {sides.map(({ on: value, label }) => <button key={value} aria-pressed={on === value} onClick={() => switchTo(value)}>{label}</button>)}
        </div>
        <label className="library-search">
          <Search size={14} />
          <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Find one" aria-label="Find a finish" />
        </label>
      </div>

      <div key={on} className="library-list" data-testid="finishes">
        {offered.length > 0 && (
          <ul>
            <li>
              <button className="library-item finish" aria-pressed={brush?.finish === null} title={side.original} onClick={() => session.pickBrush({ finish: null, on })}>
                <span className="portrait original" />
                <span className="library-name">Original</span>
              </button>
            </li>
          </ul>
        )}
        {[...new Set(found.map(kindOf))].map(kind => (
          <section key={kind} aria-label={kind}>
            <h3 className="finishes-kind">{kind}</h3>
            <ul>
              {found.filter(finish => kindOf(finish) === kind).map(({ name, about, swatch }) => (
                <li key={name}>
                  <button className="library-item finish" aria-pressed={brush?.finish === name} title={[name, about.note].filter(Boolean).join('\n')} onClick={() => session.pickBrush({ finish: name, on })}>
                    <span className="portrait"><img src={swatch} alt="" draggable={false} /></span>
                    <span className="library-name">{name}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {!offered.length && <p>Nothing here yet. <button onClick={ask}>Ask your AI</button> for {side.empty}, and try it in the model from here.</p>}
        {offered.length > 0 && !found.length && <p>Nothing matches. <button onClick={() => setQuery('')}>Show everything</button></p>}
      </div>
    </>
  )
}
