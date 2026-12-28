import { ArrowDown, DoorOpen, Folder as FolderIcon, FolderPlus, ShieldAlert, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import type { Folder } from '../folder/files'
import { agentFilesIn, canPick, canUseBrowserStorage, isKnown, listProjects, openDemo, pickFolder, recognise, resumeProject, startProject, type Opened } from '../folder/projects'
import { forgetRecent, type Recent } from '../folder/recents'
import { Bench } from './Bench'
import { Dialog } from './Dialog'
import apple from './garden/apple.webp'
import oldBirch from './garden/birch-old.webp'
import eveningHouse from './garden/house-evening.webp'
import house from './garden/house.webp'
import street from './garden/street.webp'
import { Intro } from './Intro'
import { Stones, type Stone } from './Stones'
import { Studio } from './Studio'
import { ago } from './time'
import './Welcome.css'

type Asking = { folder: Folder, agentFiles: string[] } | null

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
]

const toTheGate: Stone[] = [
  [214, 22, 6],
  [226, 68, -10],
  [212, 114, 12],
  [226, 160, -6],
]

function scrollOn(event: MouseEvent<HTMLButtonElement>) {
  event.currentTarget.closest('.welcome')?.scrollBy({ top: innerHeight * 0.6 })
}

type Props = { atProjects: boolean, onOpen: (opened: Opened) => void }

export function Welcome({ atProjects, onOpen }: Props) {
  const start = useRef<HTMLElement>(null)
  const [recents, setRecents] = useState<Recent[]>([])
  const [introducing, setIntroducing] = useState(false)
  const [asking, setAsking] = useState<Asking>(null)
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    listProjects().then(setRecents)
  }, [])

  const jumpToProjects = () => start.current?.scrollIntoView({ behavior: 'instant' })

  useLayoutEffect(() => {
    if (atProjects) jumpToProjects()
  }, [atProjects])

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

    const found = await recognise(folder)
    if (found === 'other') throw new Error(`“${folder.name}” has other files in it and isn’t an Interior Designer project. Choose an empty folder to start a new one.`)
    if (found === 'empty') return startProject(folder)
    if (await isKnown(folder)) return resumeProject(folder)

    setAsking({ folder, agentFiles: await agentFilesIn(folder) })
    return null
  })

  const add = () => recents.length ? choose() : setIntroducing(true)

  function chooseFromIntro() {
    setIntroducing(false)
    choose()
  }

  const confirm = () => attempt(async () => {
    if (!asking) return null
    setAsking(null)
    return resumeProject(asking.folder)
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

  const demo = canUseBrowserStorage() && (
    <button className="button primary" onClick={() => attempt(openDemo)} disabled={busy}>
      <DoorOpen size={20} />
      Try the demo room
    </button>
  )

  return (
    <main className="welcome">
      <div className="garden">
        <header className="welcome-top">
          <span className="logo">
            <img src="/favicon.svg" alt="" />
            <span>Interior <br />Designer</span>
          </span>

          {recents.length > 0 && <button className="projects-link" onClick={jumpToProjects}>Recent projects</button>}
        </header>

        <section className="welcome-scene">
          <img className="old-birch" src={oldBirch} alt="" />
          <picture>
            <source srcSet={eveningHouse} media="(prefers-color-scheme: dark)" />
            <img className="house" src={house} alt="The sample house from above with its roof off: a white sofa, a wall of books, a dining table and a deck" />
          </picture>
          <Stones stones={fromTheDoor} width={1440} height={960} />

          <div className="painted">
            <h1>Design interiors in 3D <br />with your own AI.</h1>
            <p>Free CAD for the rest of us.</p>
          </div>

          <a className="button primary" href="#examples">
            Keep scrolling
            <ArrowDown size={20} strokeWidth={2.5} />
          </a>
        </section>

        <div className="showing">
          <Bench />
          <Studio />
          <button className="button primary keep-scrolling" onClick={scrollOn}>
            Keep scrolling
            <ArrowDown size={20} strokeWidth={2.5} />
          </button>
        </div>

        <section className="start-section" id="start" ref={start} aria-labelledby="start-title">
          <div className="section-head">
            <h2 id="start-title">Try the demo, or start your own project</h2>
            <p>The demo is just a toy project. A real project needs to be a folder on your disk.</p>
          </div>

          <div className="start-grid">
            <dl className="trust-points">
              <div>
                <dt>Why a folder?</dt>
                <dd>We have no server. Your folder is a private playground you share with your own AI.</dd>
              </div>
              <div>
                <dt>What can this page see?</dt>
                <dd>Only the folder you pick, nothing else on your disk.</dd>
              </div>
              <div>
                <dt>Does anything leave my computer?</dt>
                <dd>We do not track, nor store anything. There are no servers. The page is purely in-browser. You use your own AI.</dd>
              </div>
            </dl>

            <div className="door-card">
              {demo}

              {canPick ? (
                <section className="projects" aria-label="Projects">
                  {recents.length > 0 && (
                    <>
                      <h3>Recent projects</h3>
                      <ul className="project-list">
                        {recents.map(recent => (
                          <li key={recent.id}>
                            <button className="project" onClick={() => reopen(recent)} disabled={busy}>
                              <FolderIcon size={18} />
                              <span className="project-name">{recent.name}</span>
                              <span className="project-note">{ago(recent.openedAt)}</span>
                            </button>
                            <button className="icon-button small forget" onClick={() => forget(recent)} aria-label={`Remove ${recent.name} from the list`}>
                              <X size={14} />
                            </button>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                  <button className="button secondary" onClick={add} disabled={busy}>
                    <FolderPlus size={20} />
                    Add a project
                  </button>
                  <ul className="project-notes">
                    <li>Pick any empty folder.</li>
                    <li>Open the same folder in Claude, Codex or any other AI.</li>
                    <li>All changes are instantly saved.</li>
                  </ul>
                </section>
              ) : (
                <p className="unsupported">
                  Your own projects need Chrome, Edge or Arc. In Brave, turn on <code>brave://flags/#file-system-access-api</code> first.
                </p>
              )}

              {problem && <p className="problem" role="alert" ref={node => node?.scrollIntoView({ block: 'nearest' })}>{problem}</p>}
            </div>
          </div>

          <div className="garden-end path">
            <img className="garden-prop prop-apple" src={apple} alt="" aria-hidden="true" />
            <Stones stones={toTheGate} width={440} height={190} />
          </div>
        </section>

        <footer className="street">
          <img src={street} alt="" />
          <a href="https://github.com/markomitranic/interior-designer" target="_blank" rel="noreferrer">Open source on GitHub</a>
        </footer>
      </div>

      {introducing && <Intro onChoose={chooseFromIntro} onClose={() => setIntroducing(false)} />}

      {asking && (
        <Dialog
          icon={<ShieldAlert size={22} />}
          title={`Is “${asking.folder.name}” yours?`}
          confirm="It’s mine, open it"
          onConfirm={confirm}
          onCancel={() => setAsking(null)}
        >
          <p><strong>Only open projects you made yourself.</strong> Never open one from someone else, not even a friend.</p>
          <p>A project is code, and your AI works freely inside it. A project made by someone else could:</p>
          <ul className="risks">
            <li><strong>Give your AI hidden instructions.</strong> Your AI can use your whole computer, so this is the worst one.</li>
            <li><strong>Change or delete your other projects.</strong></li>
            <li><strong>Run code in this tab</strong> that you never see.</li>
          </ul>
          <p>To help, we replace <strong>AGENTS.md</strong> and <strong>CLAUDE.md</strong> with our own every time a project opens, and switch off to-dos you didn’t write in this browser. Other files can still carry instructions.</p>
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
