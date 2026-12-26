import ts from 'typescript-js'

export type Remark = { at: number, message: string }

function everyNode(source: ts.SourceFile) {
  const found: ts.Node[] = []
  const visit = (node: ts.Node) => {
    found.push(node)
    ts.forEachChild(node, visit)
  }
  visit(source)
  return found
}

export function loopholes(source: ts.SourceFile): Remark[] {
  const silenced = [...source.text.matchAll(/@ts-(ignore|nocheck|expect-error)/g)].map(({ 0: word, index }): Remark =>
    ({ at: index, message: `${word} switches the check off. Fix what it hides instead.` }))
  const anys = everyNode(source).filter(({ kind }) => kind === ts.SyntaxKind.AnyKeyword)
    .map((node): Remark => ({ at: node.getStart(source), message: '‘any’ switches the check off for everything it touches. Write the real type, or ‘unknown’.' }))
  return [...silenced, ...anys]
}

export function advice(path: string, source: ts.SourceFile): Remark[] {
  const nodes = everyNode(source)
  const strayTests = path.endsWith('.test.ts') ? [] : nodes
    .filter(node => ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'test')
    .map(node => ({ at: node.getStart(source), message: 'A test only runs in a file whose name ends in .test.ts.' }))
  const chances = nodes
    .filter(node => ts.isPropertyAccessExpression(node) && node.name.text === 'random' && ts.isIdentifier(node.expression) && node.expression.text === 'Math')
    .map(node => ({ at: node.getStart(source), message: 'Math.random gives another result every time the piece is made again. Use a seeded one, like random(7) in the sample room’s shapes.' }))
  return [...strayTests, ...chances]
}
