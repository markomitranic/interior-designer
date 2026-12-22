import { useEffect } from 'react'
import { isTyping } from '../dom'
import type { Session } from '../session/session'
import type { Daylight, WallMode } from '../viewer/viewer'
import type { Panel } from './Workspace'

const nextWalls: Record<WallMode, WallMode> = { up: 'cutaway', cutaway: 'down', down: 'up' }
const nextDaylight: Record<Daylight, Daylight> = { auto: 'day', day: 'evening', evening: 'auto' }

export function useShortcuts(session: Session, panel: Panel, setPanel: (panel: Panel) => void) {
  useEffect(() => {
    const toggle = (next: Panel) => setPanel(panel === next ? null : next)

    const command = (event: KeyboardEvent) => {
      switch (event.key.toLowerCase()) {
        case 'z':
          if (event.shiftKey) session.redo()
          else session.undo()
          break
        case 'y':
          session.redo()
          break
        case 'g':
          if (event.shiftKey) session.ungroup()
          else session.group()
          break
        case 'd':
          if (session.store.get().mode !== 'plan') return
          session.duplicate()
          break
        default:
          return
      }

      event.preventDefault()
    }

    const handle = (event: KeyboardEvent) => {
      if (isTyping(event.target) || event.altKey || document.querySelector('.curtain')) return
      if (event.metaKey || event.ctrlKey) return command(event)

      const state = session.store.get()
      const floors = [...state.levels, null]
      const index = floors.indexOf(state.level)

      switch (event.key.toLowerCase()) {
        case 'escape':
          if (state.placing || state.draft) session.cancelTodo()
          else if (panel) setPanel(null)
          else session.clearSelection()
          break
        case 'f':
          session.viewer.frame()
          break
        case 'r':
          session.resetCamera()
          break
        case 'p':
          session.setMode(state.mode === 'plan' ? 'explore' : 'plan')
          break
        case 'v':
          session.setView(state.view === '2d' ? '3d' : '2d')
          break
        case 'b':
          session.toggleSidebar()
          break
        case 'delete':
        case 'backspace':
          if (state.mode !== 'plan') return
          session.stow()
          break
        case 'l':
          session.setDaylight(nextDaylight[state.daylight])
          break
        case 'n':
          session.startTodo()
          break
        case 'h':
          toggle('history')
          break
        case '?':
          toggle('help')
          break
        case 'c':
          if (!state.hasWalls || state.level === null) return
          session.setWalls(nextWalls[state.walls])
          break
        case 'pageup':
          if (index === floors.length - 1) return
          session.setLevel(floors[index + 1])
          break
        case 'pagedown':
          if (index <= 0) return
          session.setLevel(floors[index - 1])
          break
        default:
          return
      }

      event.preventDefault()
    }

    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  }, [session, panel, setPanel])
}
