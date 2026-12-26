import { X } from 'lucide-react'
import { dismissInstall, install, installApp } from '../install'
import type { Session } from '../session/session'
import { useStore } from '../session/store'
import { postponeUpdate, update } from '../update'
import './AppBanner.css'

export function AppBanner({ session }: { session: Session }) {
  const { ready, postponed } = useStore(update)
  const { offer, dismissed } = useStore(install)

  async function refresh() {
    await session.settled()
    location.reload()
  }

  if (ready && !postponed) {
    return (
      <aside className="app-banner glass" aria-label="Update the app">
        <img src="/icons/icon-192.png" alt="" />
        <p>
          <strong>A new version is out</strong>
          Your project opens again right after.
        </p>
        <button className="button primary small" onClick={refresh}>Refresh now</button>
        <button className="icon-button small" onClick={postponeUpdate} aria-label="Not now" title="Not now"><X size={15} /></button>
      </aside>
    )
  }

  if (offer && !dismissed) {
    return (
      <aside className="app-banner glass" aria-label="Install the app">
        <img src="/icons/icon-192.png" alt="" />
        <p>
          <strong>Get the app</strong>
          Its own window, without the tabs.
        </p>
        <button className="button primary small" onClick={installApp}>Install</button>
        <button className="icon-button small" onClick={dismissInstall} aria-label="Don’t show this again" title="Don’t show this again"><X size={15} /></button>
      </aside>
    )
  }

  return null
}
