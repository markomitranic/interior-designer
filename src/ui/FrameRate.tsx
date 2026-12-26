import { useEffect, useState } from 'react'
import type { Session } from '../session/session'
import { useStore } from '../session/store'
import type { Level } from '../viewer/viewer'
import './FrameRate.css'

const EVERY_MS = 500

export function FrameRate({ session }: { session: Session }) {
  const [shown, show] = useState<{ rate: number, level: Level } | null>(null)
  const { quality, preview } = useStore(session.store)

  useEffect(() => {
    let frames = 0
    let since = performance.now()

    const count = (now: number) => {
      frame = requestAnimationFrame(count)
      frames++
      if (now - since < EVERY_MS) return

      show({ rate: Math.round(frames * 1000 / (now - since)), level: session.viewer.qualityLevel() })
      frames = 0
      since = now
    }

    let frame = requestAnimationFrame(count)
    return () => cancelAnimationFrame(frame)
  }, [session])

  if (!shown) return null

  return <button className="frame-rate" title="Quality, under Camera" disabled={Boolean(preview)} onClick={() => session.showPanel('camera')}>{shown.rate} FPS | lv{quality ?? shown.level}</button>
}
