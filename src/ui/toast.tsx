import { Check, CircleAlert } from 'lucide-react'
import { createStore, useStore } from '../session/store'
import './toast.css'

type Toast = { message: string, failed: boolean, undo: (() => void) | null, key: number }

const toasts = createStore<Toast>({ message: '', failed: false, undo: null, key: 0 })
let timer: ReturnType<typeof setTimeout> | undefined

export function toast(message: string, { failed = false, undo = null }: Partial<Pick<Toast, 'failed' | 'undo'>> = {}) {
  clearTimeout(timer)
  toasts.set(state => ({ message, failed, undo, key: state.key + 1 }))
  timer = setTimeout(() => toasts.set({ message: '' }), failed || undo ? 5000 : 2200)
}

export function Toasts() {
  const { message, failed, undo, key } = useStore(toasts)
  if (!message) return null

  return (
    <div className={`toast ${failed ? 'failed' : ''}`} key={key} role="status">
      {failed ? <CircleAlert size={15} strokeWidth={2.5} /> : <Check size={15} strokeWidth={2.5} />}
      {message}
      {undo && <button onClick={() => { undo(); toasts.set({ message: '' }) }}>Undo</button>}
    </div>
  )
}
