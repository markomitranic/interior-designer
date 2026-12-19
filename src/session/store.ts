import { useSyncExternalStore } from 'react'

export function createStore<State extends object>(initial: State) {
  let state = initial
  const listeners = new Set<() => void>()

  return {
    get: () => state,

    set(patch: Partial<State> | ((current: State) => Partial<State>)) {
      state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) }
      listeners.forEach(listener => listener())
    },

    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
  }
}

export type Store<State extends object> = ReturnType<typeof createStore<State>>

export function useStore<State extends object>(store: Store<State>) {
  return useSyncExternalStore(store.subscribe, store.get)
}
