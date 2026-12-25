import type { Session, SessionState } from '../session/session'
import type { Finish } from '../viewer/viewer'
import './Paints.css'

const kindOf = ({ about }: Finish) => about.kind ?? 'Paint'

const matches = ({ name, about }: Finish, query: string) =>
  [name, about.kind, about.note, ...about.facts.flat()].some(text => text?.toLowerCase().includes(query.trim().toLowerCase()))

const describe = ({ name, about }: Finish) => [name, about.note, ...about.facts.map(([label, value]) => `${label}: ${value}`)].filter(Boolean).join('\n')

export function Paints({ session, state, query }: { session: Session, state: SessionState, query: string }) {
  const { finishes, brush } = state
  const found = finishes.filter(finish => matches(finish, query))

  if (!finishes.length) return <p>No paints yet. <button onClick={() => session.askFor('paint')}>Ask your AI</button> for a colour, a wallpaper, tiles or a floor, and try it on your walls from here.</p>

  return (
    <>
      <ul className="paints-original">
        <li>
          <button className="library-item paint" aria-pressed={brush?.finish === null} title="Bring back what the wall had" onClick={() => session.pickBrush(null)}>
            <span className="portrait no-paint" />
            <span className="library-name">Original</span>
          </button>
        </li>
      </ul>
      {[...new Set(found.map(kindOf))].map(kind => (
        <section key={kind} aria-label={kind}>
          <h3 className="paints-kind">{kind}</h3>
          <ul>
            {found.filter(finish => kindOf(finish) === kind).map(finish => (
              <li key={finish.name}>
                <button className="library-item paint" aria-pressed={brush?.finish === finish.name} title={describe(finish)} onClick={() => session.pickBrush(finish.name)}>
                  <span className="portrait"><img src={finish.swatch} alt="" draggable={false} /></span>
                  <span className="library-name">{finish.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {!found.length && <p>No paint matches.</p>}
    </>
  )
}
