import { Check } from 'lucide-react'
import { createStore, useStore } from '../session/store'
import './toast.css'

const toasts = createStore({ message: '', key: 0 })
let timer: ReturnType<typeof setTimeout> | undefined

export function toast(message: string) {
  clearTimeout(timer)
  toasts.set(state => ({ message, key: state.key + 1 }))
  timer = setTimeout(() => toasts.set({ message: '' }), 2200)
}

export function Toasts() {
  const { message, key } = useStore(toasts)
  if (!message) return null

  return (
    <div className="toast" key={key} role="status">
      <Check size={15} strokeWidth={2.5} />
      {message}
    </div>
  )
}
