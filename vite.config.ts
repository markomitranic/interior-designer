import { cpSync, createReadStream, existsSync, statSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import react from '@vitejs/plugin-react'
import * as THREE from 'three'
import { defineConfig, type Plugin } from 'vite'

const addons = join(import.meta.dirname, 'node_modules/three/examples/jsm')

const shim = [
  'const THREE = globalThis.__three',
  `export const { ${Object.keys(THREE).join(', ')} } = THREE`,
  '',
].join('\n')

const kit = [
  'const kit = globalThis.__kit',
  'export const { adjustable, decide, finishes, house } = kit',
  '',
].join('\n')

const types: Record<string, string> = {
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
}

function libraryForProjects(): Plugin {
  return {
    name: 'library-for-projects',

    configureServer(server) {
      server.middlewares.use('/three/three.js', (_, response) => {
        response.setHeader('content-type', 'text/javascript')
        response.end(shim)
      })

      server.middlewares.use('/interior-designer.js', (_, response) => {
        response.setHeader('content-type', 'text/javascript')
        response.end(kit)
      })

      server.middlewares.use('/three/addons', (request, response, next) => {
        const file = join(addons, normalize(decodeURIComponent(request.url?.split('?')[0] ?? '')))
        if (!file.startsWith(addons) || !existsSync(file) || !statSync(file).isFile()) return next()

        response.setHeader('content-type', types[extname(file)] ?? 'application/octet-stream')
        createReadStream(file).pipe(response)
      })
    },

    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'three/three.js', source: shim })
      this.emitFile({ type: 'asset', fileName: 'interior-designer.js', source: kit })
    },

    writeBundle(options) {
      cpSync(addons, join(options.dir ?? 'dist', 'three/addons'), { recursive: true })
    },
  }
}

export default defineConfig({
  plugins: [react(), libraryForProjects()],
  worker: { format: 'es' },
  server: { port: 5317 },
  build: { chunkSizeWarningLimit: 1200 },
})
