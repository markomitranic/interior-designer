import { useEffect } from 'react'
import { isTyping } from '../dom'
import type { Session } from '../session/session'
import type { Daylight, WallMode } from '../viewer/viewer'

const nextWalls: Record<WallMode, WallMode> = { down: 'cutaway', cutaway: 'up', up: 'roof', roof: 'down' }
const needsCursor = ['h', '?', 'f', 'r', 'v', 'p', 'b']
const nextDaylight: Record<Daylight, Daylight> = { auto: 'day', day: 'evening', evening: 'auto' }

export function useShortcuts(session: Session, showingHistory: boolean, showHistory: (showing: boolean) => void) {
  useEffect(() => {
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
          if (session.store.get().mode === 'explore') return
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
      const floor = state.levels.indexOf(state.level)

      if (state.walking && needsCursor.includes(event.key.toLowerCase())) session.viewer.stopWalking()

      switch (event.key.toLowerCase()) {
        case 'escape':
          if (state.walking) session.viewer.stopWalking()
          else if (state.placing || state.draft) session.cancelTodo()
          else if (showingHistory) showHistory(false)
          else session.clearSelection()
          break
        case 'f':
          session.viewer.frame()
          break
        case 'r':
          session.resetCamera()
          break
        case 'p':
          session.setMode(state.mode === 'explore' ? 'storage' : 'explore')
          break
        case 'v':
          session.setView(state.view === '2d' ? '3d' : '2d')
          break
        case 'b':
          session.toggleSidebar()
          break
        case 'delete':
        case 'backspace':
          if (state.mode === 'explore') return
          session.stow()
          break
        case 'l':
          session.setDaylight(nextDaylight[state.daylight])
          break
        case 'n':
          session.startTodo()
          break
        case 'h':
          showHistory(!showingHistory)
          break
        case '?':
          session.pickTab('help')
          break
        case 'c':
          if (state.view === '2d' || state.inside) return
          session.setWalls(nextWalls[state.walls])
          break
        case 'pageup':
          if (floor === state.levels.length - 1) return
          session.setLevel(state.levels[floor + 1])
          break
        case 'pagedown':
          if (floor <= 0) return
          session.setLevel(state.levels[floor - 1])
          break
        default:
          return
      }

      event.preventDefault()
    }

    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  }, [session, showingHistory, showHistory])
}
