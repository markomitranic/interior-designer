import { useEffect, useRef, useState } from 'react'
import type { Vector3Tuple } from 'three'
import type { Session } from '../session/session'

export type Point = { x: number, y: number }

export type Seen = Point & { hidden: boolean }

export const steady = ({ x, y }: Point): Point => ({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 })

export function useEachFrame<T>(session: Session, measure: (screen: (at: Vector3Tuple) => Seen) => T) {
  const [drawn, setDrawn] = useState<T | null>(null)

  const measuring = useRef(measure)
  measuring.current = measure

  useEffect(() => {
    let last = ''

    return session.viewer.onFrame(() => {
      const next = measuring.current(at => {
        const seen = session.viewer.toScreen(at)
        return { ...steady(seen), hidden: seen.hidden }
      })

      const key = JSON.stringify(next)
      if (key === last) return
      last = key
      setDrawn(next)
    })
  }, [session])

  return drawn
}
