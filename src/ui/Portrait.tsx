import { useEffect, useRef, useState } from 'react'
import type { Session } from '../session/session'

export function Portrait({ session, name, version }: { session: Session, name: string, version: number | null }) {
  const element = useRef<HTMLSpanElement>(null)
  const [url, setUrl] = useState<string | null>(null)

  useEffect(() => {
    let current = true
    const observer = new IntersectionObserver(([{ isIntersecting }]) => {
      if (!isIntersecting) return
      observer.disconnect()
      session.viewer.portrait(name).then(taken => { if (current) setUrl(taken) })
    })

    observer.observe(element.current!)
    return () => {
      current = false
      observer.disconnect()
    }
  }, [session, name, version])

  return <span ref={element} className="portrait">{url && <img src={url} alt="" draggable={false} />}</span>
}
