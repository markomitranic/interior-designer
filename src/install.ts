import { createStore } from './session/store'

const DISMISSED = 'install-banner'

export const install = createStore<{ offer: InstallOffer | null, dismissed: boolean }>({
  offer: null,
  dismissed: localStorage.getItem(DISMISSED) === 'no',
})

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault()
  install.set({ offer: event })
})

window.addEventListener('appinstalled', () => install.set({ offer: null }))

export async function installApp() {
  const { offer } = install.get()
  install.set({ offer: null })
  await offer?.prompt()
}

export function dismissInstall() {
  localStorage.setItem(DISMISSED, 'no')
  install.set({ dismissed: true })
}
