import { useEffect, useState } from 'react'
import type { Session } from '../session/session'
import { useStore } from '../session/store'
import type { Level } from '../viewer/viewer'
import { QualityDialog } from './QualityDialog'
import './FrameRate.css'

const EVERY_MS = 500

export function FrameRate({ session }: { session: Session }) {
  const [shown, show] = useState<{ rate: number, average: number | null, level: Level } | null>(null)
  const [choosing, setChoosing] = useState(false)
  const { quality } = useStore(session.store)

  useEffect(() => {
    let frames = 0
    let since = performance.now()

    const count = (now: number) => {
      frame = requestAnimationFrame(count)
      frames++
      if (now - since < EVERY_MS) return

      show({ rate: Math.round(frames * 1000 / (now - since)), average: session.viewer.averageRate(), level: session.viewer.qualityLevel() })
      frames = 0
      since = now
    }

    let frame = requestAnimationFrame(count)
    return () => cancelAnimationFrame(frame)
  }, [session])

  if (!shown) return null
  const level = quality ?? shown.level

  return (
    <>
      {choosing && <QualityDialog level={level} average={shown.average} chosen={quality !== null} onChoose={session.setQuality} onClose={() => setChoosing(false)} />}
      <button className="frame-rate" title="Quality" aria-haspopup="dialog" aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>{shown.rate} FPS | lv{level}</button>
    </>
  )
}
