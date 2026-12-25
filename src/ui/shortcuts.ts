import { useEffect } from 'react'
import { isTyping } from '../dom'
import type { Session } from '../session/session'
import { removeTape } from './Tapes'
import type { Daylight, WallMode } from '../viewer/viewer'

const nextWalls: Record<WallMode, WallMode> = { down: 'cutaway', cutaway: 'up', up: 'roof', roof: 'down' }
const needsCursor = ['h', '?', 'f', 'v', 'b']
const nextDaylight: Record<Daylight, Daylight> = { auto: 'day', day: 'evening', evening: 'auto' }

export function useShortcuts(session: Session, showingHistory: boolean, showHistory: (showing: boolean) => void) {
  useEffect(() => {
    let spacePan = false

    const releasePan = () => {
      if (!spacePan) return
      spacePan = false
      session.setPanning(false)
    }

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
          session.duplicate()
          break
        default:
          return
      }

      event.preventDefault()
    }

    const handle = (event: KeyboardEvent) => {
      if (isTyping(event.target) || event.altKey || document.querySelector('[aria-modal]')) return
      if (event.metaKey || event.ctrlKey) return command(event)

      const state = session.store.get()

      if (event.code === 'Space') {
        if (event.target instanceof HTMLButtonElement || event.target instanceof HTMLAnchorElement) return
        if (spacePan) return event.preventDefault()
        if (event.repeat || state.mode !== 'edit' || state.preview || state.panning) return
        spacePan = true
        session.setPanning(true)
        event.preventDefault()
        return
      }

      const tape = state.tapes.find(({ id }) => id === state.tape)
      const floor = state.levels.indexOf(state.level)

      if (state.mode === 'view' && needsCursor.includes(event.key.toLowerCase())) session.viewer.stopWalking()

      switch (event.key.toLowerCase()) {
        case 'escape':
          if (state.mode === 'view') session.setMode('edit')
          else if (state.talk.at === 'placing' || state.talk.at === 'spot') session.closeTodo()
          else if (state.tape) session.openTape(null)
          else if (state.ruler) session.dropRuler()
          else if (state.brush) session.pickBrush(state.brush.finish)
          else if (state.panning) session.setTool('select')
          else if (showingHistory) showHistory(false)
          else session.clearSelection()
          break
        case 'f':
          session.viewer.frame()
          break
        case 'r':
          if (state.mode === 'view') session.openCamera()
          else session.resetCamera()
          break
        case 'p':
          session.setMode(state.mode === 'edit' ? 'view' : 'edit')
          break
        case 'v':
          session.setFlat(!state.wantFlat)
          break
        case 'b':
          session.toggleSidebar()
          break
        case 'delete':
        case 'backspace':
          if (tape) removeTape(session, tape)
          else session.stow()
          break
        case 'l':
          session.setDaylight(nextDaylight[state.daylight])
          break
        case 'n':
          if (state.mode === 'view') return
          session.startTodo()
          break
        case 'm':
          session.toggleRuler()
          break
        case 'h':
          showHistory(!showingHistory)
          break
        case '?':
          session.pickTab('help')
          break
        case 'c':
          if (state.flat) return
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

    const release = (event: KeyboardEvent) => {
      if (event.code === 'Space') releasePan()
    }

    window.addEventListener('keydown', handle)
    window.addEventListener('keyup', release)
    window.addEventListener('blur', releasePan)
    return () => {
      releasePan()
      window.removeEventListener('keydown', handle)
      window.removeEventListener('keyup', release)
      window.removeEventListener('blur', releasePan)
    }
  }, [session, showingHistory, showHistory])
}
