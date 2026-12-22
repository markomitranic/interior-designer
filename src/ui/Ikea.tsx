import { ChevronDown, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Session, SessionState } from '../session/session'
import { countries, isDelivered, keepMarket, photoAt, readMarket, requestedIn, searchIkea, type Product } from '../studio/ikea'
import type { Todo } from '../studio/todos'
import { activeIn, labels } from './Todos'
import { useSentFile } from './useSentFile'
import './Ikea.css'

type Found = { state: 'searching' | 'failed' } | { state: 'found', products: Product[] }

type Props = { session: Session, words: string, asked: boolean, picked: Product | null, onAsk: () => void }

export function IkeaResults({ session, words, asked, picked, onAsk }: Props) {
  const [market, setMarket] = useState(readMarket)
  const [found, setFound] = useState<Found>({ state: 'searching' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!asked) return
    let current = true
    setFound({ state: 'searching' })
    searchIkea(market, words).then(
      products => { if (current) setFound({ state: 'found', products }) },
      error => {
        console.error(error)
        if (current) setFound({ state: 'failed' })
      },
    )
    return () => { current = false }
  }, [asked, market, words, attempt])

  function pickMarket(market: string) {
    keepMarket(market)
    setMarket(market)
  }

  if (!asked) return <button className="ikea-ask" onClick={onAsk}><Search size={14} /><span>Search IKEA for “{words}”</span></button>

  return (
    <section className="ikea" aria-label="From IKEA">
      <header>
        <strong>From IKEA</strong>
        <label>
          <select value={market} onChange={event => { pickMarket(event.target.value); event.target.blur() }} aria-label="IKEA country">
            {countries.map(({ market, name }) => <option key={market} value={market}>{name}</option>)}
          </select>
          <ChevronDown size={14} />
        </label>
      </header>

      {found.state === 'searching' && <p role="status">Searching IKEA…</p>}
      {found.state === 'failed' && <p role="status">IKEA’s search didn’t answer. <button onClick={() => setAttempt(attempt + 1)}>Try again</button></p>}
      {found.state === 'found' && !found.products.length && <p role="status">IKEA has nothing for “{words}”.</p>}
      {found.state === 'found' && (
        <ul lang={market.slice(3)}>
          {found.products.map(product => (
            <li key={product.number}>
              <button
                className="library-item ikea-item"
                aria-pressed={picked?.number === product.number}
                title={[product.name, product.type, product.size].filter(Boolean).join('\n')}
                onClick={() => session.askForProduct(product)}
              >
                <span className="portrait"><img src={photoAt(product, 's3')} alt="" loading="lazy" draggable={false} /></span>
                <span className="library-name">{product.name}</span>
                <small>{product.type}</small>
                {product.size && <small>{product.size}</small>}
                {product.price && <small>{product.price}</small>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export function IkeaRequests({ session, state, words }: { session: Session, state: SessionState, words: string }) {
  const requests = activeIn(state.todos).flatMap(todo => {
    const request = requestedIn(todo.messages[0].text)
    const isAwaited = request && !isDelivered(request.number, state.items) && request.name.toLowerCase().includes(words.toLowerCase())
    return isAwaited ? [{ todo, request }] : []
  })
  if (!requests.length) return null

  return (
    <section className="ikea" aria-label="On the way">
      <header>
        <strong>On the way</strong>
        {state.presence === 'away' && <button onClick={() => session.setPanel('todo')}>No AI is listening</button>}
      </header>
      <ul>
        {requests.map(({ todo, request }) => (
          <li key={todo.id}><Request session={session} todo={todo} {...request} /></li>
        ))}
      </ul>
    </section>
  )
}

function Request({ session, todo, name, photo }: { session: Session, todo: Todo, name: string, photo: string }) {
  const url = useSentFile(session, todo.id, photo)

  return (
    <button className={`library-item ikea-item ikea-request ${todo.state}`} title={`${name}\nOpen the to-do`} onClick={() => session.showTodo(todo)}>
      <span className="portrait">{url && <img src={url} alt="" draggable={false} />}</span>
      <span className="library-name">{name}</span>
      <small>{labels[todo.state]}</small>
    </button>
  )
}

export function PickedProduct({ product: { name, type, size, price }, photo }: { product: Product, photo: string }) {
  return (
    <span className="ikea-picked">
      <img src={photo} alt="" />
      <span>
        <b>{name}</b>
        <small>{[type, size].filter(Boolean).join(', ')}</small>
        <small>{price}</small>
      </span>
    </span>
  )
}
