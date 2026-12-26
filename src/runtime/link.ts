import { addressOf, mount, numberIn, stampOf } from '../bridge/serve'
import { strip } from '../check/checker'
import { listFiles, type Folder } from '../folder/files'
import { resolve } from '../paths'
import { detailsOf, isCollection, isRecord, isSame } from './details'
import { isLocal, readSource, type Imported, type Source, type Unit } from './units'

export type Log = { level: 'log' | 'info' | 'warn' | 'error', text: string }

type Read = () => Record<string, unknown>

type Made = { number: number, unit: Unit, line: number, asked: Map<string, string | null>, read: Read | null, details: unknown[], said: Log[] }

type Found = { unit: Unit, name: string } | Imported

const quoted = (text: string) => JSON.stringify(text)

const assetsIn = (asked: Made['asked']) => [...asked].flatMap(([path, stamp]) => stamp ? [path] : [])

function namesOf(sources: Map<string, Source>) {
  function follow(path: string, { from, name }: Imported): Found | null {
    if (!isLocal(from)) return { from, name }
    if (name === '*') throw new Error(`${path} exports a whole file under one name`)
    return find(resolve(path, from), name)
  }

  function find(path: string, name: string): Found | null {
    const { declared, imports, exports, stars } = sources.get(path)!
    const exported = exports.get(name)
    if (typeof exported === 'object') return follow(path, exported)
    if (exported) {
      const unit = declared.get(exported)
      return unit ? { unit, name: exported } : follow(path, imports.get(exported)!)
    }

    if (name === 'default') return null
    for (const star of stars.filter(isLocal)) {
      const found = find(resolve(path, star), name)
      if (found) return found
    }
    const [library, another] = stars.filter(star => !isLocal(star))
    if (another) throw new Error(`${path} exports everything from both ${library} and ${another}`)
    return library ? { from: library, name } : null
  }

  function all(path: string): string[] {
    const { exports, stars } = sources.get(path)!
    return [...new Set([...exports.keys(), ...stars.filter(isLocal).flatMap(star => all(resolve(path, star)).filter(name => name !== 'default'))])]
  }

  return { follow, find, all }
}

export function createLinker(root: Folder) {
  const parsed = new Map<string, Source>()
  const known = new Map<string, Made>()
  const made: (Made | undefined)[] = []
  const shared = new WeakSet<object>()
  let secretive: string[] = []

  function hides(value: unknown, seen = new Set<unknown>()): boolean {
    if (typeof value === 'function') return secretive.some(text => text !== String(value) && text.includes(String(value)))
    if (typeof value !== 'object' || value === null || seen.has(value)) return false
    seen.add(value)
    const parts = isCollection(value) ? [...value.values()] : isRecord(value) ? Object.values(value) : []
    return secretive.some(text => String(value.constructor).endsWith(text)) || parts.some(part => hides(part, seen))
  }

  function detailsIn({ read }: Made) {
    const seen = new Set<unknown>()
    return Object.values(read!()).flatMap(value => {
      if (hides(value)) return [{}]
      return typeof value === 'function' ? Object.entries(value).flat().flatMap(part => detailsOf(part, seen)) : detailsOf(value, seen)
    })
  }

  async function forgetStale() {
    const files = new Map((await listFiles(root)).map(({ path, file }) => [path.normalize(), stampOf(file)]))
    for (const [key, { read, asked }] of known) {
      const isStale = [...asked].some(([path, stamp]) => (files.get(path.normalize()) ?? null) !== stamp)
      if (!read || isStale) known.delete(key)
    }
  }

  async function readAll(texts: Map<string, string>, entries: string[]) {
    const sources = new Map<string, Source>()
    const visited = new Set<string>()

    async function visit(path: string) {
      if (visited.has(path)) return
      visited.add(path)

      const text = texts.get(path.normalize())
      if (text === undefined) throw new Error(`${path} isn’t there`)
      const last = parsed.get(path)
      const source = last?.text === text ? last : readSource(path, text, await strip(path, text))
      parsed.set(path, source)
      sources.set(path, source)
      await Promise.all(source.from.filter(isLocal).map(from => visit(resolve(path, from))))
    }

    await Promise.all(entries.map(visit))
    return sources
  }

  async function link(texts: Map<string, string>, entries: string[]) {
    const [sources] = await Promise.all([readAll(texts, entries), forgetStale()])
    secretive = [...sources.values()].flatMap(({ secretive }) => secretive)
    const { follow, find, all } = namesOf(sources)
    const linked = new Map<Unit, Made | null>()

    function bring(found: Found, as: string) {
      const from = quoted('unit' in found ? addressOf(madeFor(found.unit).number, found.unit.path) : found.from)
      return found.name === '*' ? `import*as ${as} from${from};` : `import{${found.name} as ${as}}from${from};`
    }

    function bringAll(path: string, names: Iterable<string>, as: string) {
      const found = [...names].sort().flatMap((name, index) => {
        const at = find(path, name)
        return at ? [{ line: bring(at, `${as}$${index}`), getter: `get ${quoted(name)}(){return ${as}$${index}}` }] : []
      })
      return `${found.map(({ line }) => line).join('')}const ${as}={${found.map(({ getter }) => getter).join()}};`
    }

    function importsOf({ path, uses }: Unit) {
      const { declared, imports } = sources.get(path)!
      return [...uses].map(([name, members]) => {
        const unit = declared.get(name)
        if (unit) return bring({ unit, name }, name)

        const imported = imports.get(name)
        if (!imported) return ''
        if (imported.name === '*' && isLocal(imported.from)) return bringAll(resolve(path, imported.from), members ?? all(resolve(path, imported.from)), name)

        const found = follow(path, imported)
        if (!found) throw new Error(`${path} imports ${imported.name}, which ${imported.from} doesn’t export`)
        return bring(found, name)
      }).join('')
    }

    function make(unit: Unit, imports: string): Made {
      const names = unit.names.join()
      const text = `${imports}${unit.code}\n;export{${names}};__swap.loaded(import.meta.url,()=>({${names}}));`
      const { number, asked } = mount(root, { modules: new Map([[unit.path, text]]) })
      return { number, unit, line: unit.line, asked, read: null, details: [], said: [] }
    }

    function madeFor(unit: Unit): Made {
      const done = linked.get(unit)
      if (done === null) throw new Error(`${unit.path} and a file it uses import each other`)
      if (done) return done

      linked.set(unit, null)
      const imports = importsOf(unit)
      const key = `${unit.path}\n${imports}\n${unit.bare}`
      const module = known.get(key) ?? make(unit, imports)
      module.line = unit.line
      made[module.number] = module
      known.set(key, module)
      linked.set(unit, module)
      return module
    }

    function filesBehind(path: string, seen = new Set<string>()): string[] {
      if (seen.has(path)) return []
      seen.add(path)
      return [...sources.get(path)!.from.filter(isLocal).flatMap(from => filesBehind(resolve(path, from), seen)), path]
    }

    function door(path: string) {
      const loads = filesBehind(path).flatMap(path => sources.get(path)!.units).map(madeFor)
        .flatMap(({ number, unit, read }) => read ? [] : [`import${quoted(addressOf(number, unit.path))};`])

      const others = sources.get(path)!.stars.filter(star => !isLocal(star)).map(star => `export*from${quoted(star)};`)

      const names = all(path).map((name, index) => {
        const found = find(path, name)
        if (!found) return ''
        const line = bring(found, `$${index}`)
        if (!('unit' in found) || !found.unit.functions.has(found.name)) return `${line}export{$${index} as ${name}};`
        return `${line}const $kept${index}=__swap.keep("${madeFor(found.unit).number} ${found.name}",$${index});export{$kept${index} as ${name}};`
      })

      return [...loads, ...others, ...names, 'export{};'].join('')
    }

    const behindDoors = new Set(entries.flatMap(entry => sources.get(entry)!.from.filter(isLocal).map(from => resolve(entry, from))))
    const doors = [...behindDoors].filter(path => !entries.includes(path)).map(path => [path, door(path)] as const)
    const whole = entries.map(entry => [entry, sources.get(entry)!.code] as const)
    const { number, asked } = mount(root, { modules: new Map([...whole, ...doors]) })
    const used = [...linked.values()].flatMap(module => module ?? [])

    return {
      number,
      used,
      reused: new Set(used.filter(({ read }) => read)),
      waits: /\b(async|await|Promise)\b|\.then\b/.test(sources.get(entries[0])!.code),
      settings: () => used.flatMap(({ unit, read }) => unit.isLive && read ? Object.values(read()).filter(value => Object(value) !== value) : []),
      served: () => new Set([...sources.keys(), ...assetsIn(asked), ...used.flatMap(({ asked }) => assetsIn(asked))]),
    }
  }

  return {
    link,

    loaded(url: string, read: Read) {
      const module = made[numberIn(url)]!
      module.read = read
      module.details = detailsIn(module)
      for (const detail of module.details) if (Object(detail) === detail) shared.add(detail as object)
    },

    isShared: (resource: unknown) => shared.has(resource as object),

    forgetChanged(used: Made[]) {
      const changed = new Set(used.filter(module => module.read && !isSame(module.details, detailsIn(module))))
      for (const [key, module] of known) if (changed.has(module)) known.delete(key)
      return [...changed]
    },

    madeBy: (number: number) => made[number],

    whereNow: (stack: string) => stack.replace(/(\/project\/(\d+)\/[^\s:()]+:)(\d+)/g, (_, start, number, line) => {
      const module = made[Number(number)]
      return `${start}${Number(line) + (module ? module.line - module.unit.line : 0)}`
    }),
  }
}
