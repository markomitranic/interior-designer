import { Mouse, MouseRight, X, ZoomIn } from 'lucide-react'
import { useEffect, useState } from 'react'
import { MoveKeys, useHeldKeys } from './Walking'
import './MovingHint.css'

const MOVING_HINT = 'moving-hint'
const moves = ['KeyW', 'KeyA', 'KeyS', 'KeyD']

export function MovingHint({ writing, flat }: { writing: boolean, flat: boolean }) {
  const [shown, setShown] = useState(() => localStorage.getItem(MOVING_HINT) !== 'no')
  const held = useHeldKeys()
  const moving = moves.some(code => held.includes(code))

  useEffect(() => {
    if (moving) setShown(false)
  }, [moving])

  useEffect(() => {
    const leave = ({ target }: Event) => target instanceof HTMLCanvasElement && setShown(false)
    window.addEventListener('pointerdown', leave)
    window.addEventListener('wheel', leave)
    return () => {
      window.removeEventListener('pointerdown', leave)
      window.removeEventListener('wheel', leave)
    }
  }, [])

  function dismiss() {
    localStorage.setItem(MOVING_HINT, 'no')
    setShown(false)
  }

  return (
    <aside className={`moving-hint ${shown && !writing ? '' : 'gone'}`} aria-label="How to move around">
      <dl className="key-strip">
        <div>
          <dt><Mouse strokeWidth={1.5} /></dt>
          <dd>{flat ? 'Drag up for 3D' : 'Drag to look'}</dd>
        </div>
        <div>
          <MoveKeys held={held} />
          <dd>Move</dd>
        </div>
        <div>
          <dt><ZoomIn strokeWidth={1.5} /></dt>
          <dd>{flat ? 'Scroll to zoom' : 'Scroll in or out'}</dd>
        </div>
        {!flat && (
          <div>
            <dt><MouseRight strokeWidth={1.5} /></dt>
            <dd>Right-click to walk</dd>
          </div>
        )}
      </dl>
      <button className="icon-button small" onClick={dismiss} aria-label="Don’t show this again" title="Don’t show this again"><X size={15} /></button>
    </aside>
  )
}
