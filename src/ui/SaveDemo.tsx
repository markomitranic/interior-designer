import { HardDriveDownload } from 'lucide-react'
import { useState } from 'react'
import { canPick, pickFolder, saveDemo, type Opened } from '../folder/projects'
import type { Session } from '../session/session'
import { toast } from './toast'
import './SaveDemo.css'

export type Saving = { busy: boolean, save: () => void }

export function useSaveDemo(session: Session, { folder }: Opened, onOpen: (opened: Opened) => void): Saving {
  const [busy, setBusy] = useState(false)

  async function save() {
    try {
      const target = await pickFolder()
      if (!target) return

      setBusy(true)
      await session.settled()
      onOpen(await saveDemo(folder, target))
      toast(`Saved in “${target.name}”`)
    } catch (error) {
      console.error(error)
      toast((error as Error).message, { failed: true })
      setBusy(false)
    }
  }

  return { busy, save }
}

function SaveButton({ saving: { busy, save } }: { saving: Saving }) {
  if (!canPick) return <p>This browser can’t save it. Open the demo in Chrome, Edge or Arc instead.</p>

  return (
    <button className="button primary small" onClick={save} disabled={busy}>
      <HardDriveDownload size={15} />
      {busy ? 'Saving…' : 'Save to your computer'}
    </button>
  )
}

export function DemoNotice({ changed, saving }: { changed: boolean, saving: Saving }) {
  return (
    <aside className={`demo-notice glass ${changed ? 'changed' : ''}`} aria-label="Save the demo">
      {changed && <p><strong>This is only the demo.</strong> Your changes are gone when you leave, unless you save it as your own project.</p>}
      <SaveButton saving={saving} />
    </aside>
  )
}

export function DemoReply() {
  return (
    <section className="demo-reply">
      <h3>Your AI can’t reach the demo</h3>
      <p>Save it to your computer to tell your AI what to change, right here.</p>
    </section>
  )
}
