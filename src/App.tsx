import { lazy, Suspense, useEffect, useState } from 'react'
import { startServing } from './bridge/serve'
import { hasPermission } from './folder/files'
import { resumeProject, type Opened } from './folder/projects'
import { lastRecent, leaveLast } from './folder/recents'
import { Toasts } from './ui/toast'
import { Welcome } from './ui/Welcome'

const workspace = import('./ui/Workspace')

const Workspace = lazy(() => workspace.then(module => ({ default: module.Workspace })))

type Boot = { state: 'starting' } | { state: 'ready', resumed: Opened | null } | { state: 'failed', message: string }

async function boot(): Promise<Boot> {
  await startServing()

  const last = await lastRecent().catch(() => null)
  if (!last || !await hasPermission(last.handle).catch(() => false)) return { state: 'ready', resumed: null }

  const resumed = await resumeProject(last.handle).catch(() => null)
  return { state: 'ready', resumed }
}

export function App() {
  const [booted, setBooted] = useState<Boot>({ state: 'starting' })
  const [opened, setOpened] = useState<Opened | null>(null)

  useEffect(() => {
    boot().then(
      result => {
        setBooted(result)
        if (result.state === 'ready') setOpened(result.resumed)
      },
      error => setBooted({ state: 'failed', message: (error as Error).message }),
    )
  }, [])

  if (booted.state === 'starting') return null

  if (booted.state === 'failed') {
    return (
      <main className="failed">
        <h1>The viewer couldn't start</h1>
        <p>{booted.message}</p>
        <button className="button primary" onClick={() => location.reload()}>Reload</button>
      </main>
    )
  }

  async function leave() {
    await leaveLast()
    setOpened(null)
  }

  return (
    <>
      {opened ? <Suspense><Workspace key={opened.demo ? 'demo' : 'project'} project={opened} onOpen={setOpened} onLeave={leave} /></Suspense> : <Welcome onOpen={setOpened} />}
      <Toasts />
    </>
  )
}
