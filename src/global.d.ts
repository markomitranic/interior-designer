type PermissionMode = { mode: 'read' | 'readwrite' }

interface FileSystemHandle {
  queryPermission?(descriptor: PermissionMode): Promise<PermissionState>
  requestPermission?(descriptor: PermissionMode): Promise<PermissionState>
}

interface Window {
  showDirectoryPicker?(options?: { id?: string, mode?: 'read' | 'readwrite' }): Promise<FileSystemDirectoryHandle>
}

declare var __three: typeof import('three')
declare var __kit: typeof import('./kit')
