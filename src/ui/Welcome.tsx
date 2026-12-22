import { ArrowDown, Folder as FolderIcon, FolderOpen, FolderPlus, ShieldAlert, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Folder } from '../folder/files'
import { canUseBrowserStorage, inspect, listProjects, openDemo, pickFolder, resumeProject, startProject, type Opened } from '../folder/projects'
import { forgetRecent, type Recent } from '../folder/recents'
import { Dialog } from './Dialog'
import oldBirch from './garden/birch-old.webp'
import eveningHouse from './garden/house-evening.webp'
import house from './garden/house.webp'
import street from './garden/street.webp'
import { Intro } from './Intro'
import { Stones, type Stone } from './Stones'
import { Storyline } from './Storyline'
import { ago } from './time'
import './Welcome.css'

type Asking = { kind: 'trust' | 'other', folder: Folder, agentFiles: string[] } | null

const canPick = typeof window.showDirectoryPicker === 'function'

const fromTheDoor: Stone[] = [
  [1392, 560, -10],
  [1356, 602, 8],
  [1308, 638, -6],
  [1254, 668, 12],
  [1196, 692, -8],
  [1136, 712, 6],
  [1074, 730, -12],
  [1012, 748, 8],
  [950, 766, -6],
  [890, 788, 10],
  [832, 814, -10],
  [778, 844, 6],
  [728, 878, -8],
  [684, 916, 12],
  [648, 958, -6],
  [656, 1004, 10],
  [640, 1050, -8],
  [654, 1096, 6],
  [640, 1142, -10],
  [652, 1188, 8],
  [638, 1234, -6],
  [650, 1280, 12],
]

export function Welcome({ onOpen }: { onOpen: (opened: Opened) => void }) {
  const [recents, setRecents] = useState<Recent[]>([])
  const [introducing, setIntroducing] = useState(false)
  const [asking, setAsking] = useState<Asking>(null)
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    listProjects().then(setRecents)
  }, [])

  async function attempt(action: () => Promise<Opened | null>) {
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

    const { found, known, agentFiles } = await inspect(folder)
    if (found === 'empty') return startProject(folder)
    if (found === 'project' && known) return resumeProject(folder)

    setAsking({ kind: found === 'project' ? 'trust' : 'other', folder, agentFiles })
    return null
  })

  function chooseFromIntro() {
    setIntroducing(false)
    choose()
  }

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
    setRecents(await listProjects())
  }

  const demoLink = canUseBrowserStorage() && (
    <button className="demo-link" onClick={() => attempt(openDemo)} disabled={busy}>
      Try the demo room
    </button>
  )

  return (
    <main className="welcome">
      <div className="garden">
        <header className="welcome-top">
          <span className="plate">Interior Designer</span>
        </header>

        <section className="welcome-scene">
          <img className="old-birch" src={oldBirch} alt="" />
          <picture>
            <source srcSet={eveningHouse} media="(prefers-color-scheme: dark)" />
            <img className="house" src={house} alt="The demo house from above with its roof off: a white sofa, a wall of books, a dining table and a deck" />
          </picture>
          <Stones stones={fromTheDoor} width={1440} height={960} />

          <h1>Design your home <br />with your AI.</h1>

          <div className="welcome-start">
            <p className="lede">
              Your project is stored on your computer, and your AI can interact with it and freely build it.
              No subscriptions and no sign-ups. Just talk to your own Claude Code, Codex, Cursor or Cowork.
            </p>

            {canPick ? (
              <div className="welcome-actions">
                <button className="button primary" onClick={() => setIntroducing(true)} disabled={busy}>
                  <FolderPlus size={18} />
                  New project
                </button>
                <button className="button secondary" onClick={choose} disabled={busy}>
                  <FolderOpen size={18} />
                  Open project
                </button>
                {demoLink}
              </div>
            ) : (
              <>
                <p className="unsupported">
                  Projects live in folders on your computer, which this browser can't open yet. Use Chrome, Edge or Arc.
                  In Brave, turn on <code>brave://flags/#file-system-access-api</code> first.
                </p>
                {demoLink}
              </>
            )}

            {problem && <p className="problem" role="alert" ref={node => node?.scrollIntoView({ block: 'nearest' })}>{problem}</p>}

            {recents.length > 0 && (
              <section className="recents" aria-label="Recent projects">
                <h2>Recent projects</h2>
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
          </div>

          <a className="button secondary scroll-cue" href="#how-it-works">
            See how it works
            <ArrowDown size={20} strokeWidth={2.5} />
          </a>
        </section>

        <Storyline>
          {canPick ? (
            <button className="button primary" onClick={choose} disabled={busy}>
              <FolderPlus size={18} />
              Choose a folder
            </button>
          ) : demoLink}
        </Storyline>

        <footer className="street">
          <img src={street} alt="" />
          <a href="https://github.com/markomitranic/interior-designer" target="_blank" rel="noreferrer">Open source on GitHub</a>
        </footer>
      </div>

      {introducing && <Intro onChoose={chooseFromIntro} onClose={() => setIntroducing(false)} />}

      {asking && (
        <Dialog
          icon={<ShieldAlert size={22} />}
          title={asking.kind === 'trust' ? `Is “${asking.folder.name}” yours?` : `Start a project in “${asking.folder.name}”?`}
          confirm={asking.kind === 'trust' ? 'It’s mine, open it' : 'Start project'}
          onConfirm={confirm}
          onCancel={() => setAsking(null)}
        >
          {asking.kind === 'trust' ? (
            <>
              <p><strong>Only open projects you made yourself.</strong> Never open one from someone else, not even a friend.</p>
              <p>A project is code, and your AI works freely inside it. A project made by someone else could:</p>
              <ul className="risks">
                <li><strong>Give your AI hidden instructions.</strong> Your AI can use your whole computer, so this is the worst one.</li>
                <li><strong>Change or delete your other projects.</strong></li>
                <li><strong>Run code in this tab</strong> that you never see.</li>
              </ul>
              <p>To help, we replace <strong>AGENTS.md</strong> and <strong>CLAUDE.md</strong> with our own every time a project opens. Other files can still carry instructions.</p>
            </>
          ) : (
            <>
              <p>This folder already has other files in it. We'll add <strong>scene.js</strong> and keep them.</p>
              <p><strong>AGENTS.md</strong> and <strong>CLAUDE.md</strong> belong to Interior Designer. We write ours every time the project opens and replace any that are there.</p>
            </>
          )}
          {asking.agentFiles.length > 0 && (
            <div className="agent-files">
              <p>This folder also has instructions or settings for AI tools, which we leave alone. They can make your AI run commands. Look inside before you start your AI here.</p>
              <ul>
                {asking.agentFiles.map(name => <li key={name}><code>{name}</code></li>)}
              </ul>
            </div>
          )}
        </Dialog>
      )}
    </main>
  )
}
