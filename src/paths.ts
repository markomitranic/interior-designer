export const isTyped = (path: string) => path.endsWith('.ts')

export const isCode = (path: string) => /\.(ts|m?js)$/.test(path)

const isTest = (path: string) => path.endsWith('.test.ts')

export const isWorkshop = (path: string) => path.endsWith('.workshop.ts')

export const entriesIn = (paths: string[]) => ['scene.ts', ...paths.filter(isTest)]

export const encodePath = (path: string) => path.split('/').map(encodeURIComponent).join('/')

export const decodePath = (path: string) => path.replace(/(%[0-9a-f]{2})+/gi, decodeURIComponent)

export const resolve = (from: string, to: string) => decodePath(new URL(to, `http://project/${encodePath(from)}`).pathname.slice(1))
