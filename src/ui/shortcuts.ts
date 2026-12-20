import { useEffect } from 'react'
import type { Session, SessionState } from '../session/session'
import type { WallMode } from '../viewer/viewer'

type Panels = {
  panel: 'history' | 'help' | null
  toggle: (panel: 'history' | 'help') => void
  close: () => void
}

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))

const nextWalls: Record<WallMode, WallMode> = { up: 'cutaway', cutaway: 'down', down: 'up' }

export function useShortcuts(session: Session, state: SessionState, panels: Panels) {
  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      if (isTyping(event.target) || event.metaKey || event.ctrlKey || event.altKey) return

      const levelIndex = state.levels.indexOf(state.level ?? NaN)

      if (event.key === 'Escape') {
        if (state.placing || state.draft) session.cancelNote()
        else if (panels.panel) panels.close()
        else session.clearSelection()
      } else if (event.key === 'f' || event.key === 'F') {
        session.frame()
      } else if (event.key === 'r' || event.key === 'R') {
        session.resetCamera()
      } else if (event.key === 'p' || event.key === 'P') {
        session.setPlan(!state.plan)
      } else if (event.key === 'n' || event.key === 'N') {
        session.startNote()
      } else if (event.key === 'h' || event.key === 'H') {
        panels.toggle('history')
      } else if (event.key === '?') {
        panels.toggle('help')
      } else if ((event.key === 'c' || event.key === 'C') && state.hasWalls) {
        session.setWalls(nextWalls[state.walls])
      } else if (event.key === 'PageUp' && levelIndex >= 0 && levelIndex < state.levels.length - 1) {
        session.setLevel(state.levels[levelIndex + 1])
      } else if (event.key === 'PageDown' && levelIndex > 0) {
        session.setLevel(state.levels[levelIndex - 1])
      } else {
        return
      }

      event.preventDefault()
    }

    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  }, [session, state, panels])
}
