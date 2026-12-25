import { useEffect, useRef } from 'react'
import type { Brush as BrushState, Session, SessionState } from '../session/session'
import './Brush.css'

const roller = (tone: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" fill="none" stroke-linejoin="round" stroke-linecap="round">
<g stroke="#151716" stroke-opacity=".45" stroke-width="5"><path d="M22 7h5v8H14v4"/><rect x="3" y="3" width="19" height="8" rx="2"/><path d="M14 20v8"/></g>
<g stroke="#fff" stroke-width="3.4"><path d="M22 7h5v8H14v4"/><path stroke-width="6" d="M14 21v6"/></g>
<path stroke="#151716" stroke-width="1.6" d="M22 7h5v8H14v4"/><path stroke="#151716" stroke-width="3.6" d="M14 21v6"/>
<rect x="3" y="3" width="19" height="8" rx="2" fill="${tone}" stroke="#fff" stroke-width="1.6"/></svg>`

const cursorFor = (tone: string) => `url("data:image/svg+xml,${encodeURIComponent(roller(tone))}") 4 7, crosshair`

export function Brush({ session, state, brush: { finish, on } }: { session: Session, state: SessionState, brush: BrushState }) {
  const pointer = useRef({ clientX: 0, clientY: 0, shiftKey: false, onStage: false })
  const tone = state.finishes.find(offered => offered.name === finish && offered.on === on)?.tone ?? '#ffffff'

  useEffect(() => {
    const { viewer } = session
    let stale = true

    const follow = ({ clientX, clientY, shiftKey, target, buttons }: PointerEvent) => {
      if (buttons) return
      pointer.current = { clientX, clientY, shiftKey, onStage: target instanceof HTMLCanvasElement }
      stale = true
    }

    const switchRoom = ({ shiftKey }: KeyboardEvent) => {
      if (pointer.current.shiftKey === shiftKey) return
      pointer.current.shiftKey = shiftKey
      stale = true
    }

    const stopDrawing = viewer.onFrame(() => {
      if (!stale) return
      stale = false
      const { clientX, clientY, shiftKey, onStage } = pointer.current
      viewer.tryPaint(onStage ? viewer.brushAt(clientX, clientY, on, shiftKey) : [], finish)
    })

    window.addEventListener('pointermove', follow)
    window.addEventListener('keydown', switchRoom)
    window.addEventListener('keyup', switchRoom)
    return () => {
      stopDrawing()
      window.removeEventListener('pointermove', follow)
      window.removeEventListener('keydown', switchRoom)
      window.removeEventListener('keyup', switchRoom)
      viewer.tryPaint([], finish)
    }
  }, [session, finish, on])

  useEffect(() => {
    document.querySelector<HTMLElement>('.stage')!.style.setProperty('--brush', cursorFor(tone))
  }, [tone])

  return (
    <div className="placing-hint glass">
      {on === 'floors' && (finish ? 'Click a floor to lay it' : 'Click a floor to bring back the original')}
      {on === 'walls' && state.flat && <>Walls are easier to reach in 3D <kbd>V</kbd></>}
      {on === 'walls' && !state.flat && <>{finish ? 'Click a wall or a ceiling to try it' : 'Click a wall to bring back the original'} <span><kbd>⇧</kbd> Whole room</span></>}
      <kbd>Esc</kbd>
    </div>
  )
}
