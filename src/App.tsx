import { lazy, Suspense, useEffect, useState } from 'react'
import { startServing } from './bridge/serve'
import { hasPermission } from './folder/files'
import { resumeProject, type Opened } from './folder/projects'
import { closeInThisTab, openInThisTab } from './folder/recents'
import { Toasts } from './ui/toast'
import { Welcome } from './ui/Welcome'

const workspace = import('./ui/Workspace')

const Workspace = lazy(() => workspace.then(module => ({ default: module.Workspace })))

type Boot = { state: 'starting' } | { state: 'ready', resumed: Opened | null } | { state: 'failed', message: string }

const isRefresh = () => performance.getEntriesByType('navigation').some(entry => (entry as PerformanceNavigationTiming).type === 'reload')

async function boot(): Promise<Boot> {
  await startServing()

  if (!isRefresh()) closeInThisTab()

  const open = await openInThisTab().catch(() => null)
  if (!open || !await hasPermission(open.handle).catch(() => false)) return { state: 'ready', resumed: null }

  const resumed = await resumeProject(open.handle).catch(() => null)
  return { state: 'ready', resumed }
}

export function App() {
  const [booted, setBooted] = useState<Boot>({ state: 'starting' })
  const [opened, setOpened] = useState<Opened | null>(null)
  const [switching, setSwitching] = useState(false)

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

  function leave() {
    closeInThisTab()
    setSwitching(true)
    setOpened(null)
  }

  return (
    <>
      {opened ? <Suspense><Workspace key={opened.demo ? 'demo' : 'project'} project={opened} onOpen={setOpened} onLeave={leave} /></Suspense> : <Welcome atProjects={switching} onOpen={setOpened} />}
      <Toasts />
    </>
  )
}
