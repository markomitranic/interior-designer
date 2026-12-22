import { useEffect, useState } from 'react'
import type { Session } from '../session/session'

const carriesFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files') ?? false

const attached = (files: Iterable<File>) => [...files].map(file => ({ file, label: file.name }))

export function useDrops(session: Session) {
  const [dropping, setDropping] = useState(false)

  useEffect(() => {
    const over = (event: DragEvent) => {
      if (!carriesFiles(event)) return
      event.preventDefault()
      setDropping(true)
    }

    const leave = (event: DragEvent) => {
      if (!event.relatedTarget) setDropping(false)
    }

    const drop = (event: DragEvent) => {
      if (!carriesFiles(event)) return
      event.preventDefault()
      setDropping(false)
      session.attach(attached(event.dataTransfer!.files))
    }

    const paste = (event: ClipboardEvent) => {
      const { files, types = [] } = event.clipboardData ?? {}
      const isFormattedText = types.includes('text/html') && types.includes('text/plain')
      if (!files?.length || isFormattedText) return
      event.preventDefault()
      session.attach(attached(files))
    }

    window.addEventListener('dragover', over)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    window.addEventListener('paste', paste)
    return () => {
      window.removeEventListener('dragover', over)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
      window.removeEventListener('paste', paste)
    }
  }, [session])

  return dropping
}
