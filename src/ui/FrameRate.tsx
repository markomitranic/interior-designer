import { useEffect, useState } from 'react'
import './FrameRate.css'

const EVERY_MS = 500

export function FrameRate() {
  const [rate, setRate] = useState<number | null>(null)

  useEffect(() => {
    let frames = 0
    let since = performance.now()

    const count = (now: number) => {
      frame = requestAnimationFrame(count)
      frames++
      if (now - since < EVERY_MS) return

      setRate(Math.round(frames * 1000 / (now - since)))
      frames = 0
      since = now
    }

    let frame = requestAnimationFrame(count)
    return () => cancelAnimationFrame(frame)
  }, [])

  if (rate === null) return null
  return <span className="frame-rate" aria-hidden="true">{rate} FPS</span>
}
