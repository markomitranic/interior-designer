import { Check, CircleAlert } from 'lucide-react'
import { createStore, useStore } from '../session/store'
import './toast.css'

const toasts = createStore({ message: '', failed: false, key: 0 })
let timer: ReturnType<typeof setTimeout> | undefined

export function toast(message: string, failed = false) {
  clearTimeout(timer)
  toasts.set(state => ({ message, failed, key: state.key + 1 }))
  timer = setTimeout(() => toasts.set({ message: '' }), failed ? 5000 : 2200)
}

export function Toasts() {
  const { message, failed, key } = useStore(toasts)
  if (!message) return null

  return (
    <div className={`toast ${failed ? 'failed' : ''}`} key={key} role="status">
      {failed ? <CircleAlert size={15} strokeWidth={2.5} /> : <Check size={15} strokeWidth={2.5} />}
      {message}
    </div>
  )
}
