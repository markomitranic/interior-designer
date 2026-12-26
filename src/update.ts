import { createStore } from './session/store'

const FIVE_MINUTES = 5 * 60_000

export const update = createStore({ ready: false, postponed: false })

const isLoaded = (path: string) => document.querySelector(`[src="${path}"], [href="${path}"]`) !== null

async function check() {
  if (document.hidden || update.get().ready) return

  const page = await fetch('/', { cache: 'no-store' }).then(response => response.text()).catch(() => '')
  const bundles = [...page.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(([, path]) => path)
  if (!bundles.every(isLoaded)) update.set({ ready: true })
}

setInterval(check, FIVE_MINUTES)
document.addEventListener('visibilitychange', check)

export const postponeUpdate = () => update.set({ postponed: true })
