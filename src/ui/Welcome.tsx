import { ArrowRight, Folder as FolderIcon, FolderOpen, FolderPlus, ShieldAlert, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Folder } from '../folder/files'
import { canUseBrowserStorage, inspect, openDemo, pickFolder, resumeProject, startProject, type Opened } from '../folder/projects'
import { forgetRecent, listRecents, type Recent } from '../folder/recents'
import { Dialog } from './Dialog'
import { ago } from './time'
import './Welcome.css'

type Asking = { kind: 'trust' | 'other', folder: Folder } | null

const canPick = typeof window.showDirectoryPicker === 'function'

export function Welcome({ onOpen }: { onOpen: (opened: Opened) => void }) {
  const [recents, setRecents] = useState<Recent[]>([])
  const [asking, setAsking] = useState<Asking>(null)
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    listRecents().then(setRecents)
  }, [])

  async function attempt(action: () => Promise<Opened | null | void>) {
    setProblem('')
    setBusy(true)

    try {
      const opened = await action()
      if (opened) onOpen(opened)
    } catch (error) {
      setProblem((error as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const choose = () => attempt(async () => {
    const folder = await pickFolder()
    if (!folder) return null

    const { found, known } = await inspect(folder)
    if (found === 'empty') return startProject(folder)
    if (found === 'project' && known) return resumeProject(folder)

    setAsking({ kind: found === 'project' ? 'trust' : 'other', folder })
    return null
  })

  const confirm = () => attempt(async () => {
    if (!asking) return null
    const { kind, folder } = asking
    setAsking(null)
    return kind === 'trust' ? resumeProject(folder) : startProject(folder)
  })

  const reopen = (recent: Recent) => attempt(async () => {
    try {
      return await resumeProject(recent.handle)
    } catch (error) {
      if ((error as DOMException).name !== 'NotFoundError') throw error
      await forget(recent)
      throw new Error(`“${recent.name}” isn't there anymore. It may have been moved or deleted.`)
    }
  })

  async function forget(recent: Recent) {
    await forgetRecent(recent.id)
    setRecents(await listRecents())
  }

  return (
    <main className="welcome">
      <section className="welcome-intro">
        <div className="brand">
          <img src="/favicon.svg" alt="" width={28} height={28} />
          Interior Designer
        </div>

        <h1>Design your home with your AI.</h1>
        <p className="lede">
          Your project is a folder on your computer. Your AI builds the 3D model in it, and you walk through it here.
          Free, open source, and nothing leaves your computer.
        </p>

        {canPick ? (
          <div className="welcome-actions">
            <button className="button primary" onClick={choose} disabled={busy}>
              <FolderPlus size={17} />
              New project
            </button>
            <button className="button secondary" onClick={choose} disabled={busy}>
              <FolderOpen size={17} />
              Open project
            </button>
          </div>
        ) : (
          <p className="unsupported">
            Projects live in folders on your computer, which this browser can't open yet. Use Chrome, Edge or Arc.
            In Brave, turn on <code>brave://flags/#file-system-access-api</code> first.
          </p>
        )}

        {canPick && <p className="hint">For a new project, pick or create an empty folder.</p>}

        {problem && <p className="problem" role="alert">{problem}</p>}

        {recents.length > 0 && (
          <section className="recents" aria-label="Recent projects">
            <h2>Recent</h2>
            <ul>
              {recents.slice(0, 6).map(recent => (
                <li key={recent.id}>
                  <button className="recent" onClick={() => reopen(recent)} disabled={busy}>
                    <FolderIcon size={17} />
                    <span className="recent-name">{recent.name}</span>
                    <span className="recent-time">{ago(recent.openedAt)}</span>
                  </button>
                  <button className="icon-button small forget" onClick={() => forget(recent)} aria-label={`Remove ${recent.name} from the list`}>
                    <X size={14} />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {canUseBrowserStorage() && (
          <button className="demo-link" onClick={() => attempt(openDemo)} disabled={busy}>
            Try the demo room
            <ArrowRight size={15} />
          </button>
        )}

        <footer>
          <a href="https://github.com/markomitranic/interior-designer" target="_blank" rel="noreferrer">Open source on GitHub</a>
          <span>Works with Claude Code, Codex, Cursor and any AI that can edit files.</span>
        </footer>
      </section>

      <figure className="welcome-picture" aria-hidden="true">
        <img src="/demo-room.jpg" alt="" />
      </figure>

      {asking && (
        <Dialog
          icon={<ShieldAlert size={22} />}
          title={asking.kind === 'trust' ? `Open “${asking.folder.name}”?` : `Start a project in “${asking.folder.name}”?`}
          confirm={asking.kind === 'trust' ? 'Open project' : 'Start project'}
          onConfirm={confirm}
          onCancel={() => setAsking(null)}
        >
          {asking.kind === 'trust' ? (
            <p>
              This folder already has a model. A model is code that runs in this tab, so only open projects that you or your AI made, or that come from someone you trust.
            </p>
          ) : (
            <>
              <p>This folder already has other files in it.</p>
              <p>We'll add <strong>scene.js</strong>, <strong>AGENTS.md</strong> and <strong>CLAUDE.md</strong> next to them and won't touch anything else.</p>
            </>
          )}
        </Dialog>
      )}
    </main>
  )
}
