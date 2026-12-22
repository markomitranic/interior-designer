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

export function DemoCurtain({ saving }: { saving: Saving }) {
  return (
    <div className="demo-curtained">
      <header>To-dos</header>
      <ol aria-hidden="true">
        <li className="you">Can we try the sofa in moss green?</li>
        <li>Done. The room gets a little darker, so I can go lighter too.</li>
        <li className="you">Lighter, please. And lower that lamp 20 cm.</li>
        <li>Both are in. Have a look from the window.</li>
      </ol>
      <section>
        <h2>Not available in the demo</h2>
        <p>Here you tell your AI what to change, and it answers. It can’t reach the demo, which only lives in your browser. Save it to an empty folder and carry on from there.</p>
        <SaveButton saving={saving} />
      </section>
    </div>
  )
}
