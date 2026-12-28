import { useEffect, useRef, useState } from 'react'

const RESTS_AFTER_MS = 1200

type Listen = (listener: () => void) => () => void

const always = () => performance.now()

export function useStirring(listen: Listen, read: () => unknown = always) {
  const [stirring, setStirring] = useState(false)
  const reading = useRef(read)
  reading.current = read

  useEffect(() => {
    let last = reading.current()
    let rest: ReturnType<typeof setTimeout> | undefined

    const stop = listen(() => {
      const now = reading.current()
      if (now === last) return
      last = now
      setStirring(true)
      clearTimeout(rest)
      rest = setTimeout(() => setStirring(false), RESTS_AFTER_MS)
    })

    return () => {
      stop()
      clearTimeout(rest)
    }
  }, [listen])

  return stirring
}
