import { useEffect, useState } from 'react'
import type { Session } from '../session/session'

export function useSentFile(session: Session, todo: string, name: string) {
  const [url, setUrl] = useState('')

  useEffect(() => {
    let created = ''
    let gone = false

    if (/\.(png|jpe?g|webp|gif|avif)$/i.test(name)) session.fileOf(todo, name).then(file => {
      if (!file || gone) return
      created = URL.createObjectURL(file)
      setUrl(created)
    })

    return () => {
      gone = true
      URL.revokeObjectURL(created)
    }
  }, [session, todo, name])

  return url
}
