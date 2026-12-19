import type { Folder } from './files'

export type Recent = { id: string, name: string, handle: Folder, openedAt: number }

const database = new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open('interior-designer', 1)

  request.onupgradeneeded = () => {
    request.result.createObjectStore('recents', { keyPath: 'id' })
    request.result.createObjectStore('settings')
  }

  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error)
})

async function run<T>(store: 'recents' | 'settings', mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>) {
  const transaction = (await database).transaction(store, mode)
  const request = action(transaction.objectStore(store))

  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export async function listRecents() {
  const recents = await run<Recent[]>('recents', 'readonly', store => store.getAll())
  return recents.sort((a, b) => b.openedAt - a.openedAt)
}

export async function findRecent(handle: Folder) {
  for (const recent of await listRecents()) {
    if (await recent.handle.isSameEntry(handle)) return recent
  }

  return null
}

export async function rememberRecent(handle: Folder) {
  const known = await findRecent(handle)
  const recent: Recent = { id: known?.id ?? crypto.randomUUID(), name: handle.name, handle, openedAt: Date.now() }

  await run('recents', 'readwrite', store => store.put(recent))
  await run('settings', 'readwrite', store => store.put(recent.id, 'last'))
  return recent
}

export async function forgetRecent(id: string) {
  await run('recents', 'readwrite', store => store.delete(id))
}

export async function lastRecent() {
  const id = await run<string | undefined>('settings', 'readonly', store => store.get('last'))
  const recents = await listRecents()
  return recents.find(recent => recent.id === id) ?? null
}

export async function leaveLast() {
  await run('settings', 'readwrite', store => store.delete('last'))
}
