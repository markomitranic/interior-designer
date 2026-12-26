import ts from 'typescript-js'
import tsBlankSpace from 'ts-blank-space'
import { entriesIn, isCode, isTyped, resolve } from '../paths'
import type { Sources } from '../studio/history'
import type { Answer, Checked, Problem, Question } from './checker'
import { advice, loopholes, type Remark } from './rules'

const PROJECT = '/project/'
const MISSING_MODULE = new Set([2307, 2792, 2882])
const UNUSED = new Set([6133, 6138, 6192, 6196, 6198, 6199])

const options: ts.CompilerOptions = {
  target: ts.ScriptTarget.ES2024,
  lib: ['lib.es2024.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'],
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  moduleDetection: ts.ModuleDetectionKind.Force,
  types: [],
  strict: true,
  noUnusedLocals: true,
  noFallthroughCasesInSwitch: true,
  allowJs: true,
  noEmit: true,
  skipLibCheck: true,
  isolatedModules: true,
  verbatimModuleSyntax: true,
  erasableSyntaxOnly: true,
  allowImportingTsExtensions: true,
}

let project = new Map<string, string>()

const isLocal = (name: string) => name.startsWith('.')

const pathOf = (from: string, name: string) => resolve(from, name).normalize()

async function start() {
  const response = await fetch('/types.json')
  if (!response.ok) throw new Error('The types didn’t load.')

  const library = new Map(Object.entries(await response.json() as Record<string, string>))
  const read = (path: string) => path.startsWith(PROJECT) ? project.get(path.slice(PROJECT.length)) : library.get(path)

  const host = { fileExists: (path: string) => read(path) !== undefined, readFile: read }

  function find(name: string, from: string): ts.ResolvedModuleWithFailedLookupLocations {
    if (!from.startsWith(PROJECT) || !isLocal(name)) return ts.resolveModuleName(name, from, options, host)
    const path = pathOf(from.slice(PROJECT.length), name)
    return { resolvedModule: isCode(path) && project.has(path) ? { resolvedFileName: `${PROJECT}${path}`, extension: path.slice(path.lastIndexOf('.')) } : undefined }
  }

  return ts.createLanguageService({
    ...host,
    getCompilationSettings: () => options,
    getCurrentDirectory: () => PROJECT,
    getDefaultLibFileName: () => '/lib/lib.es2024.d.ts',
    getScriptFileNames: () => [...project.keys()].map(path => `${PROJECT}${path}`),
    getScriptVersion: path => project.get(path.slice(PROJECT.length)) ?? '',
    getScriptSnapshot(path) {
      const text = read(path)
      return text === undefined ? undefined : ts.ScriptSnapshot.fromString(text)
    },
    resolveModuleNameLiterals: (names, from) => names.map(({ text }) => find(text, from)),
  })
}

let service: ReturnType<typeof start> | null = null

function startOnce() {
  service ??= start()
  service.catch(() => { service = null })
  return service
}

function reached() {
  const found = new Set(entriesIn([...project.keys()]).filter(path => project.has(path)))
  for (const path of found) {
    const { importedFiles } = ts.preProcessFile(project.get(path)!)
    for (const { fileName } of importedFiles) if (isLocal(fileName) && project.has(pathOf(path, fileName))) found.add(pathOf(path, fileName))
  }
  return found
}

async function check(sources: Sources): Promise<Checked> {
  const service = await startOnce()
  project = new Map(sources.map(([path, text]) => [path.normalize(), text]))
  const program = service.getProgram()!
  const used = reached()
  const errors: Problem[] = []
  const warnings: Problem[] = []

  for (const path of [...project.keys()].filter(isTyped)) {
    const source = program.getSourceFile(`${PROJECT}${path}`)!
    const file = source.fileName
    const problemAt = ({ at, message }: Remark): Problem => {
      const { line, character } = source.getLineAndCharacterOfPosition(at)
      return { file: path, line: line + 1, column: character + 1, message }
    }
    const said = ({ start = 0, length = 0, code, messageText }: ts.Diagnostic) => {
      const name = source.text.slice(start + 1, start + length - 1)
      const isMissing = MISSING_MODULE.has(code) && isLocal(name)
      return problemAt({ at: start, message: isMissing ? `Can’t find ${pathOf(path, name)}. Import a code file of this project by the path from here and its own name, like ./table.ts.` : ts.flattenDiagnosticMessageText(messageText, '\n') })
    }

    const found = service.getSemanticDiagnostics(file)

    const list = used.has(path) ? errors : warnings
    list.push(
      ...service.getSyntacticDiagnostics(file).map(said),
      ...loopholes(source).map(problemAt),
      ...found.filter(({ code }) => !UNUSED.has(code)).map(said),
    )
    warnings.push(...found.filter(({ code }) => UNUSED.has(code)).map(said), ...advice(path, source).map(problemAt))
  }

  const logs = warnings.map(({ file, line, column, message }) => ({ level: 'warn' as const, text: `${file}:${line}:${column} ${message}` }))
  return { errors, logs, used: [...used] }
}

const answerTo = async (question: Question) => question.ask === 'strip' ? tsBlankSpace(question.text) : check(question.sources)

onmessage = async ({ data }: MessageEvent<Question & { id: number }>) => {
  const answer: Answer = await answerTo(data).then(
    answer => ({ id: data.id, answer }),
    (error: Error) => ({ id: data.id, error: error.message }),
  )
  postMessage(answer)
}
