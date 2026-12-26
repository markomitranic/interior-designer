type PermissionMode = { mode: 'read' | 'readwrite' }

interface FileSystemHandle {
  queryPermission?(descriptor: PermissionMode): Promise<PermissionState>
  requestPermission?(descriptor: PermissionMode): Promise<PermissionState>
}

interface InstallOffer extends Event {
  prompt(): Promise<unknown>
}

interface WindowEventMap {
  beforeinstallprompt: InstallOffer
}

interface Window {
  showDirectoryPicker?(options?: { id?: string, mode?: 'read' | 'readwrite' }): Promise<FileSystemDirectoryHandle>
}

declare var __three: typeof import('three')
declare var __kit: typeof import('./kit')
declare var __swap: {
  loaded: (url: string, read: () => Record<string, unknown>) => void
  keep: (address: string, make: (...args: unknown[]) => unknown) => unknown
}
