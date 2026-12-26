import { useEffect, useRef } from 'react'
import type { Session } from '../session/session'
import { useStore } from '../session/store'

export function Portrait({ session, name, version }: { session: Session, name: string, version: number | null }) {
  const element = useRef<HTMLSpanElement>(null)
  const { [name]: url } = useStore(session.thumbnails)

  useEffect(() => {
    const observer = new IntersectionObserver(([{ isIntersecting }]) => {
      if (!isIntersecting) return
      observer.disconnect()
      session.wantThumbnail(name)
    })

    observer.observe(element.current!)
    return () => observer.disconnect()
  }, [session, name, version])

  return <span ref={element} className="portrait">{url && <img src={url} alt="" draggable={false} />}</span>
}
