import { useEffect, useEffectEvent } from 'react'

export function useEscape(onEscape: () => void) {
  const escape = useEffectEvent(onEscape)

  useEffect(() => {
    const listen = (event: KeyboardEvent) => event.key === 'Escape' && escape()
    window.addEventListener('keydown', listen)
    return () => window.removeEventListener('keydown', listen)
  }, [])
}
