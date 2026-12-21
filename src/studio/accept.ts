import { parse, type AnyNode, type CallExpression, type ImportDeclaration, type Program, type Property, type SpreadElement } from 'acorn'
import { listFiles, writeFile, type Folder } from '../folder/files'

const MODULE = 'interior-designer'

const SIMPLE = ['CallExpression', 'NewExpression', 'Identifier', 'MemberExpression']

const isNode = (value: unknown): value is AnyNode => typeof (value as AnyNode | null)?.type === 'string'

function everyNode(root: Program) {
  const found: AnyNode[] = []
  const visit = (node: AnyNode) => {
    found.push(node)
    for (const value of Object.values(node)) for (const child of [value].flat()) if (isNode(child)) visit(child)
  }

  visit(root)
  return found
}

const isDecide = (node: AnyNode): node is CallExpression =>
  node.type === 'CallExpression' && node.callee.type === 'Identifier' && node.callee.name === 'decide'

const keyOf = (property: Property | SpreadElement) =>
  property.type !== 'Property' ? null
    : property.key.type === 'Identifier' ? property.key.name
      : property.key.type === 'Literal' ? String(property.key.value)
        : null

function optionIn(call: CallExpression, option: string) {
  const options = call.arguments[1]
  if (options?.type !== 'ObjectExpression') return null

  const property = options.properties.find(candidate => keyOf(candidate) === option)
  return property?.type === 'Property' ? property.value : null
}

function codeOf(source: string, build: AnyNode) {
  if (build.type === 'ArrowFunctionExpression' && build.body.type !== 'BlockStatement') {
    const body = source.slice(build.body.start, build.body.end)
    return SIMPLE.includes(build.body.type) ? body : `(${body})`
  }

  return `(${source.slice(build.start, build.end)})()`
}

type Edit = { start: number, end: number, text: string }

const nameOf = (node: AnyNode) =>
  node.type === 'Identifier' ? node.name
    : node.type === 'MemberExpression' && node.property.type === 'Identifier' ? node.property.name
      : null

const isNothing = (build: AnyNode) =>
  build.type === 'ArrowFunctionExpression' && build.body.type === 'NewExpression' && build.body.arguments.length === 0 && nameOf(build.body.callee) === 'Group'

function listHolding(nodes: AnyNode[], call: CallExpression) {
  for (const node of nodes) {
    const items: (AnyNode | null)[] | null =
      node.type === 'CallExpression' || node.type === 'NewExpression' ? node.arguments
        : node.type === 'ArrayExpression' ? node.elements
          : null

    if (items?.includes(call)) return items
  }

  return null
}

function cut(items: (AnyNode | null)[], item: AnyNode): Edit {
  const index = items.indexOf(item)
  const next = items[index + 1]
  const previous = items[index - 1]
  if (next) return { start: item.start, end: next.start, text: '' }
  if (previous) return { start: previous.end, end: item.end, text: '' }
  return { start: item.start, end: item.end, text: '' }
}

function removal(nodes: AnyNode[], call: CallExpression): Edit | null {
  const items = listHolding(nodes, call)
  return items && cut(items, call)
}

function parsed(source: string) {
  try {
    return parse(source, { ecmaVersion: 'latest', sourceType: 'module' })
  } catch {
    return null
  }
}

function lineEnd(source: string, node: AnyNode) {
  const after = source.slice(node.end).match(/^\r?\n/)?.[0].length ?? 0
  const blank = source.slice(0, node.start).endsWith('\n\n') && /^\r?\n/.test(source.slice(node.end + after))
  return node.end + after + (blank ? 1 : 0)
}

function unimport(source: string, imported: ImportDeclaration): Edit {
  const decide = imported.specifiers.find(specifier => specifier.local.name === 'decide')
  if (imported.specifiers.length > 1 && decide) return cut(imported.specifiers, decide)

  return { start: imported.start, end: lineEnd(source, imported), text: '' }
}

function rewrite(source: string, decision: string, option: string) {
  const program = parsed(source)
  if (!program) return null

  const nodes = everyNode(program)
  const calls = nodes.filter(isDecide)
  const call = calls.find(candidate => {
    const name = candidate.arguments[0]
    return name?.type === 'Literal' && name.value === decision
  })
  if (!call) return null

  const build = optionIn(call, option)
  if (!build) return null

  const edits: Edit[] = [(isNothing(build) && removal(nodes, call)) || { start: call.start, end: call.end, text: codeOf(source, build) }]

  const imported = nodes.find((node): node is ImportDeclaration => node.type === 'ImportDeclaration' && node.source.value === MODULE)
  if (imported && calls.length === 1) edits.push(unimport(source, imported))

  return edits
    .sort((a, b) => b.start - a.start)
    .reduce((text, edit) => text.slice(0, edit.start) + edit.text + text.slice(edit.end), source)
}

export async function acceptOption(folder: Folder, decision: string, option: string) {
  const scripts = (await listFiles(folder)).filter(({ path }) => /\.m?js$/.test(path))

  for (const { path, file } of scripts) {
    const source = await file.text()
    if (!source.includes(decision)) continue

    const next = rewrite(source, decision, option)
    if (next !== null) return writeFile(folder, path, next)
  }

  throw new Error(`Couldn’t find “${decision}” in the code. Ask your AI to keep “${option}”.`)
}
