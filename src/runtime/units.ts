import { parse, type AnyNode, type Identifier, type Pattern } from 'acorn'

export type Imported = { from: string, name: string }

type Uses = Map<string, Set<string> | null>

export type Unit = { path: string, names: string[], functions: Set<string>, isLive: boolean, bare: string, code: string, line: number, uses: Uses }

export type Source = {
  text: string
  code: string
  units: Unit[]
  declared: Map<string, Unit>
  imports: Map<string, Imported>
  exports: Map<string, string | Imported>
  stars: string[]
  from: string[]
  secretive: string[]
}

type Statement = { kind: 'function' | 'value' | 'let' | 'loose', names: string[], prefix: string, node: AnyNode, uses: Uses }

const DEFAULT = '$default'

const CHANGING = new Set(['add', 'clear', 'copy', 'delete', 'fill', 'next', 'pop', 'push', 'reverse', 'set', 'shift', 'sort', 'splice', 'unshift'])

export const isLocal = (from: string) => from.startsWith('.')

const isNode = (value: unknown): value is AnyNode => typeof (value as AnyNode | null)?.type === 'string'

function childrenOf(node: AnyNode) {
  const isWord = 'computed' in node && !node.computed
  const word = !isWord ? null : node.type === 'MemberExpression' ? node.property : 'key' in node ? node.key : null
  return Object.values(node).flatMap(value => Array.isArray(value) ? value : [value]).filter((child): child is AnyNode => isNode(child) && child !== word)
}

function namesIn(pattern: Pattern | null): string[] {
  switch (pattern?.type) {
    case 'Identifier': return [pattern.name]
    case 'ObjectPattern': return pattern.properties.flatMap(property => namesIn(property.type === 'RestElement' ? property.argument : property.value))
    case 'ArrayPattern': return pattern.elements.flatMap(namesIn)
    case 'AssignmentPattern': return namesIn(pattern.left)
    case 'RestElement': return namesIn(pattern.argument)
    default: return []
  }
}

function declaredBy(node: AnyNode): string[] {
  if (node.type === 'VariableDeclaration') return node.declarations.flatMap(({ id }) => namesIn(id))
  return (node.type === 'FunctionDeclaration' || node.type === 'ClassDeclaration') && node.id ? [node.id.name] : []
}

function usesOf(node: AnyNode, uses: Uses = new Map()) {
  if (node.type === 'Identifier') uses.set(node.name, null)
  else if (node.type === 'MemberExpression' && !node.computed && node.object.type === 'Identifier') {
    const { name } = node.object
    const known = uses.get(name)
    if (known !== null) uses.set(name, new Set(known).add((node.property as Identifier).name))
  } else for (const child of childrenOf(node)) usesOf(child, uses)
  return uses
}

const isFunction = (node: AnyNode | null | undefined): node is Extract<AnyNode, { params: Pattern[] }> =>
  node?.type === 'FunctionDeclaration' || node?.type === 'ArrowFunctionExpression' || node?.type === 'FunctionExpression'

const hasVar = (node: AnyNode): boolean =>
  (node.type === 'VariableDeclaration' && node.kind === 'var') || (!isFunction(node) && childrenOf(node).some(hasVar))

const declaredIn = (node: AnyNode): string[] => [...declaredBy(node), ...isFunction(node) ? [] : childrenOf(node).flatMap(declaredIn)]

function changedBy(node: AnyNode): string[] {
  let target: AnyNode | null = null
  if (node.type === 'AssignmentExpression') target = node.left
  if (node.type === 'UpdateExpression') target = node.argument
  if (node.type === 'CallExpression' && node.callee.type === 'MemberExpression' && CHANGING.has((node.callee.property as Identifier).name)) target = node.callee.object
  while (target?.type === 'MemberExpression') target = target.object
  return namesIn(target as Pattern | null)
}

function secretiveIn(node: AnyNode, around: { node: AnyNode, names: Set<string> }[] = [], found = new Set<AnyNode>()) {
  if (node.type === 'ClassBody' && node.body.some(part => part.type === 'PropertyDefinition' && part.key.type === 'PrivateIdentifier')) found.add(node)

  for (const name of changedBy(node)) {
    const owner = around.find(({ names }) => names.has(name))
    if (owner && owner !== around[0]) found.add(owner.node)
  }

  const inside = isFunction(node) ? [{ node, names: new Set([...node.params.flatMap(namesIn), ...childrenOf(node).flatMap(declaredIn)]) }, ...around] : around
  for (const child of childrenOf(node)) secretiveIn(child, inside, found)
  return found
}

function kindOf(node: AnyNode): Statement['kind'] {
  if (isFunction(node) || node.type === 'ClassDeclaration') return 'function'
  if (node.type !== 'VariableDeclaration') return 'loose'
  if (node.kind !== 'const') return 'let'
  return node.declarations.every(({ init }) => isFunction(init)) ? 'function' : 'value'
}

function reach<Item>(from: Iterable<Item>, next: (item: Item) => Iterable<Item>) {
  const reached = new Set(from)
  for (const item of reached) for (const other of next(item)) reached.add(other)
  return reached
}

function together(statements: Statement[]) {
  const declaredAt = new Map(statements.flatMap(({ names }, at) => names.map(name => [name, at] as const)))
  const links = statements.map(({ uses }) => new Set([...uses.keys()].flatMap(name => declaredAt.get(name) ?? [])))
  const usersOf = (at: number) => links.flatMap((used, user) => used.has(at) ? [user] : [])
  const touchedBy = (at: number) => reach(links[at], other => statements[other].kind === 'function' ? links[other] : [])

  function join(at: number, others: Iterable<number>) {
    for (const other of others) {
      links[at].add(other)
      links[other].add(at)
    }
  }

  function groups() {
    const reached = links.map((_, at) => reach([at], other => links[other]))
    return statements
      .map((_, at) => [...reached[at]].filter(other => reached[other].has(at)).sort((one, other) => one - other))
      .filter(([first], at) => first === at)
  }

  const runs = (at: number) => statements[at].kind !== 'function'

  statements.forEach(({ kind }, at) => join(at, kind === 'let' ? usersOf(at) : kind === 'loose' ? touchedBy(at) : []))

  for (;;) {
    const found = groups()
    const torn = found.flatMap(group => {
      const running = group.filter(runs)
      const between = statements.flatMap((_, at) => at > running[0] && at < running.at(-1)! && runs(at) && !group.includes(at) ? [at] : [])
      return between.length ? [{ at: running[0], between }] : []
    })
    if (!torn.length) {
      const startOf = (group: number[]) => group.find(runs) ?? group[0]
      return found.sort((one, other) => startOf(one) - startOf(other)).map(group => group.map(at => statements[at]))
    }
    torn.forEach(({ at, between }) => join(at, between))
  }
}

const blank = (text: string) => text.replace(/.*\n/g, '\n').replace(/[^\n]/g, ' ')

function unitOf(path: string, text: string, statements: Statement[]): Unit {
  const names = statements.flatMap(({ names }) => names)
  const uses: Uses = new Map()
  let code = ''
  let at = 0

  for (const { node, prefix, uses: used } of statements) {
    code += `${blank(text.slice(at, node.start))}${prefix}${text.slice(node.start, node.end)};`
    at = node.end

    for (const [name, members] of used) {
      if (names.includes(name)) continue
      const known = uses.get(name)
      uses.set(name, members && known !== null ? new Set([...known ?? [], ...members]) : null)
    }
  }

  return {
    path,
    names,
    functions: new Set(statements.filter(({ kind }) => kind === 'function').flatMap(({ names }) => names)),
    isLive: statements.some(({ kind }) => kind === 'let'),
    bare: statements.map(({ node }) => text.slice(node.start, node.end)).join(';'),
    code,
    line: text.slice(0, statements[0].node.start).split('\n').length,
    uses,
  }
}

export function constantsIn({ path, names, functions }: Unit) {
  const constants = names.filter(name => !functions.has(name))
  return `${path}: ${(constants.length ? constants : names).map(name => name === DEFAULT ? 'default' : name).join(', ')}`
}

const wordOf = (node: AnyNode) => node.type === 'Identifier' ? node.name : String((node as { value?: unknown }).value)

export function readSource(path: string, text: string, code: string): Source {
  const statements: Statement[] = []
  const imports: Source['imports'] = new Map()
  const exports: Source['exports'] = new Map()
  const stars: string[] = []
  const from: string[] = []

  function add(node: AnyNode) {
    const names = declaredBy(node)
    statements.push({ kind: kindOf(node), names, prefix: '', node, uses: usesOf(node) })
    return names
  }

  for (const node of parse(code, { ecmaVersion: 'latest', sourceType: 'module' }).body) {
    if ('source' in node && node.source) from.push(String(node.source.value))

    switch (node.type) {
      case 'ImportDeclaration':
        for (const specifier of node.specifiers) {
          const name = specifier.type === 'ImportNamespaceSpecifier' ? '*' : specifier.type === 'ImportDefaultSpecifier' ? 'default' : wordOf(specifier.imported)
          imports.set(specifier.local.name, { from: String(node.source.value), name })
        }
        break
      case 'ExportAllDeclaration':
        if (node.exported) throw new Error(`${path} exports a whole file under one name`)
        stars.push(String(node.source.value))
        break
      case 'ExportNamedDeclaration':
        for (const { local, exported } of node.specifiers) {
          exports.set(wordOf(exported), node.source ? { from: String(node.source.value), name: wordOf(local) } : wordOf(local))
        }
        if (node.declaration) for (const name of add(node.declaration)) exports.set(name, name)
        break
      case 'ExportDefaultDeclaration': {
        const { declaration } = node
        const [name] = declaredBy(declaration)
        exports.set('default', name ?? DEFAULT)
        if (name) add(declaration)
        else statements.push({ kind: isFunction(declaration) ? 'function' : 'value', names: [DEFAULT], prefix: `const ${DEFAULT}=`, node: declaration, uses: usesOf(declaration) })
        break
      }
      case 'EmptyStatement':
        break
      default:
        if (node.type !== 'VariableDeclaration' && hasVar(node)) throw new Error(`${path} has a var inside a block`)
        add(node)
    }
  }

  const secretive = statements.flatMap(({ node }) => [...secretiveIn(node)].map(({ start, end }) => code.slice(start, end)))
  const units = together(statements).map(group => unitOf(path, code, group))
  return { text, code, units, declared: new Map(units.flatMap(unit => unit.names.map(name => [name, unit] as const))), imports, exports, stars, from, secretive }
}
