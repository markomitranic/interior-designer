import { ArrowUpRight, Copy, CopyPlus, Group, PackageOpen, PackagePlus, Trash2, Undo2, Ungroup, X } from 'lucide-react'
import type { Session, SessionState } from '../session/session'
import type { About as AboutText } from '../viewer/about'
import type { Finish, Item } from '../viewer/viewer'
import { Fields } from './Fields'
import { Portrait } from './Portrait'
import { toast } from './toast'
import './Details.css'

const LISTED = 6

const centimetres = (metres: number) => Math.round(metres * 100)

function whereabouts({ about, standing }: Item) {
  const place = !standing ? 'Not in the model' : standing === 1 ? 'In the model' : `${standing} in the model`
  return about.kind ? `${about.kind} · ${place}` : place
}

async function copyName(name: string) {
  await navigator.clipboard.writeText(name)
  toast('Name copied')
}

export function Details({ session, state }: { session: Session, state: SessionState }) {
  const { selection, selected, group, items, finishes, brush } = state
  const finish = brush && finishes.find(({ name, on }) => name === brush.finish && on === brush.on)
  if (finish) return <Picked finish={finish} onClose={() => session.pickBrush(brush)} />

  const item = items.find(({ name }) => name === state.item) ?? null
  const several = selected.length > 1
  const name = selection?.name ?? item?.name
  if (!name) return null

  return (
    <section className="details glass" aria-label="Details" data-testid="details">
      {item && !several && <Portrait session={session} name={item.name} version={state.updatedAt} />}

      <header>
        <h2>{several ? group ?? `${selected.length} objects` : name}</h2>
        {selection && !several && (
          <button className="icon-button small" onClick={() => copyName(name)} data-tip="Copy the name" data-tip-side="end" aria-label="Copy name">
            <Copy size={14} />
          </button>
        )}
        <button className="icon-button small" onClick={session.clearSelection} aria-label="Clear selection">
          <X size={15} />
        </button>
      </header>

      {several
        ? <Members names={selected} />
        : <About item={item} size={selection?.size ?? item!.size} />}

      {!several && selection?.fields && <Fields session={session} fields={selection.fields} props={selection.props!} disabled={state.preview !== null} />}

      <Actions session={session} state={state} item={item} />
    </section>
  )
}

function About({ item, size: [width, height, depth] }: { item: Item | null, size: Item['size'] }) {
  return (
    <>
      <small>{item ? whereabouts(item) : 'Fixed in place'}</small>
      <Facts about={item?.about ?? null} size={`${centimetres(width)} × ${centimetres(depth)} × ${centimetres(height)} cm`} />
    </>
  )
}

function Facts({ about, size }: { about: AboutText | null, size?: string }) {
  return (
    <>
      <dl>
        {size && <div><dt>Size</dt><dd>{size}</dd></div>}
        {about?.facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
      {about?.note && <p>{about.note}</p>}
      {about && about.links.length > 0 && (
        <nav aria-label="Links">
          {about.links.map(([label, url]) => <a key={label} href={url} target="_blank" rel="noreferrer">{label}<ArrowUpRight size={13} /></a>)}
        </nav>
      )}
    </>
  )
}

function Picked({ finish: { name, on, about, swatch }, onClose }: { finish: Finish, onClose: () => void }) {
  return (
    <section className="details glass" aria-label="Details" data-testid="details">
      <span className="portrait sample"><img src={swatch} alt="" /></span>
      <header>
        <h2>{name}</h2>
        <button className="icon-button small" onClick={onClose} aria-label="Put the brush away"><X size={15} /></button>
      </header>
      <small>{[about.kind, on === 'walls' ? 'for walls' : 'for floors'].filter(Boolean).join(', ')}</small>
      <Facts about={about} />
    </section>
  )
}

function Members({ names }: { names: string[] }) {
  const listed = names.length > LISTED ? names.slice(0, LISTED - 1) : names

  return (
    <ul>
      {listed.map(name => <li key={name} title={name}>{name}</li>)}
      {listed.length < names.length && <li className="more">and {names.length - listed.length} more</li>}
    </ul>
  )
}

function Actions({ session, state, item }: { session: Session, state: SessionState, item: Item | null }) {
  const { selected, movable, group, groupable, items } = state
  const several = selected.length > 1
  const onlyCopies = movable && !selected.some(chosen => items.some(({ name }) => name === chosen))

  if (movable) return (
    <footer>
      {groupable && (
        <button className="button secondary small" onClick={session.group} data-tip="Move them as one  ⌘G" data-tip-side="up">
          <Group size={14} />
          Group
        </button>
      )}
      {group && (
        <button className="button secondary small" onClick={session.ungroup} data-tip="Move them one by one  ⇧⌘G" data-tip-side="up">
          <Ungroup size={14} />
          Ungroup
        </button>
      )}
      <button className="button secondary small" onClick={session.duplicate} data-tip="⌘D" data-tip-side="up">
        <CopyPlus size={14} />
        Duplicate
      </button>
      <button className={`button secondary small ${onlyCopies ? 'danger' : ''}`} onClick={session.stow} data-tip="⌫" data-tip-side="up">
        {onlyCopies ? <Trash2 size={14} /> : <PackagePlus size={14} />}
        {onlyCopies ? several ? 'Delete copies' : 'Delete copy' : 'Stow'}
      </button>
    </footer>
  )

  if (!item) return null

  if (item.stowed) return (
    <footer>
      <button className="button primary small" onClick={() => session.takeOut(item.name)} data-tip="Or drag it into the model" data-tip-side="up">
        <Undo2 size={14} />
        Put it back
      </button>
    </footer>
  )

  return <footer><span><PackageOpen size={14} /> Drag it into the model to place one</span></footer>
}
