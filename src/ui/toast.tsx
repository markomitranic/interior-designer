import { Check, CircleAlert } from 'lucide-react'
import { createStore, useStore } from '../session/store'
import './toast.css'

type Action = { label: string, run: () => void }

type Toast = { message: string, failed: boolean, action: Action | null, key: number }

const toasts = createStore<Toast>({ message: '', failed: false, action: null, key: 0 })
let timer: ReturnType<typeof setTimeout> | undefined

export function toast(message: string, { failed = false, action = null }: Partial<Pick<Toast, 'failed' | 'action'>> = {}) {
  clearTimeout(timer)
  toasts.set(state => ({ message, failed, action, key: state.key + 1 }))
  timer = setTimeout(() => toasts.set({ message: '' }), failed || action ? 5000 : 2200)
}

export function Toasts() {
  const { message, failed, action, key } = useStore(toasts)
  if (!message) return null

  return (
    <div className={`toast ${failed ? 'failed' : ''}`} key={key} role="status">
      {failed ? <CircleAlert size={15} strokeWidth={2.5} /> : <Check size={15} strokeWidth={2.5} />}
      {message}
      {action && <button onClick={() => { toasts.set({ message: '' }); action.run() }}>{action.label}</button>}
    </div>
  )
}
