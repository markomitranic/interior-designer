import { cpSync, createReadStream, existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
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

const withoutImportMap = (file: string) => readFileSync(file, 'utf8').replaceAll("from 'three';", "from '/three/three.js';")

const kitNames: Record<keyof typeof import('./src/kit'), true> = { adjustable: true, decide: true, expect: true, finishes: true, gap: true, house: true, keysOf: true, measure: true, test: true }

const kit = [
  'const kit = globalThis.__kit',
  `export const { ${Object.keys(kitNames).join(', ')} } = kit`,
  '',
].join('\n')

const importable = {
  '/node_modules/@types/three/package.json': { exports: { '.': './build/three.module.d.ts', './addons/*.js': './examples/jsm/*.d.ts' } },
  '/node_modules/interior-designer/package.json': { exports: { '.': './index.ts' } },
}

const flagged = {
  '/node_modules/@types/three/src/core/Object3D.d.ts': 'ObjectFlags',
  '/node_modules/@types/three/src/materials/Material.d.ts': 'MaterialFlags',
}

function typesForProjects() {
  const found: Record<string, string> = {}

  const take = (from: string, to: string, wanted: RegExp) => {
    for (const path of readdirSync(join(import.meta.dirname, from), { recursive: true, encoding: 'utf8' })) {
      if (wanted.test(path)) found[`${to}/${path.replaceAll('\\', '/')}`] = readFileSync(join(import.meta.dirname, from, path), 'utf8')
    }
  }

  take('node_modules/typescript-js/lib', '/lib', /^lib\.(es(5|20\d\d)|dom|decorators).*\.d\.ts$/)
  take('node_modules/@types/three', '/node_modules/@types/three', /\.d\.ts$/)
  take('src/kit', '/node_modules/interior-designer', /\.ts$/)

  for (const [path, description] of Object.entries(importable)) found[path] = JSON.stringify(description)

  for (const [path, flags] of Object.entries(flagged)) {
    const typed = found[path].replace('userData: Record<string, any>', `userData: import('interior-designer').${flags}`)
    if (typed === found[path]) throw new Error(`${path} no longer declares userData the way it did`)
    found[path] = typed
  }

  return JSON.stringify(found)
}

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

      server.middlewares.use('/types.json', (_, response) => {
        response.setHeader('content-type', 'application/json')
        response.end(typesForProjects())
      })

      server.middlewares.use('/three/addons', (request, response, next) => {
        const file = join(addons, normalize(decodeURIComponent(request.url?.split('?')[0] ?? '')))
        if (!file.startsWith(addons) || !existsSync(file) || !statSync(file).isFile()) return next()

        response.setHeader('content-type', types[extname(file)] ?? 'application/octet-stream')
        if (extname(file) === '.js') response.end(withoutImportMap(file))
        else createReadStream(file).pipe(response)
      })
    },

    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'three/three.js', source: shim })
      this.emitFile({ type: 'asset', fileName: 'interior-designer.js', source: kit })
      this.emitFile({ type: 'asset', fileName: 'types.json', source: typesForProjects() })
    },

    writeBundle(options) {
      const copy = join(options.dir ?? 'dist', 'three/addons')
      cpSync(addons, copy, { recursive: true })
      for (const path of readdirSync(copy, { recursive: true, encoding: 'utf8' })) {
        if (extname(path) === '.js') writeFileSync(join(copy, path), withoutImportMap(join(copy, path)))
      }
    },
  }
}

export default defineConfig({
  resolve: { alias: { typescript: 'typescript-js' } },
  plugins: [react(), libraryForProjects()],
  worker: { format: 'es' },
  optimizeDeps: { include: ['typescript-js', 'ts-blank-space'] },
  server: { port: 5317 },
  build: { chunkSizeWarningLimit: 1200 },
})
