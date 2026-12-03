import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { parse } from '@vue/compiler-sfc'

const layers = ['app', 'pages', 'widgets', 'features', 'entities', 'shared']

export function boundaryError(from, to) {
  if (!to.startsWith('src/')) return 'production imports outside src'
  const source = from.split('/')
  const target = to.split('/')
  if (source[1] === 'platform' && target[1] !== 'platform')
    return 'platform depends on application'
  if (
    target[1] === 'platform' &&
    source[1] !== 'platform' &&
    target.slice(3).join('/') !== 'index.ts'
  ) {
    return 'platform internal import'
  }
  if (target[1] !== 'modules') {
    if (source[1] === 'modules' && target[1] !== 'platform')
      return 'MFE depends on shell'
    return
  }
  if (source[1] !== 'modules') {
    if (target.slice(3).join('/') !== 'index.ts') return 'MFE internal import'
    return
  }
  if (source[2] !== target[2]) return 'cross-MFE import'
  const sourceLayer = layers.indexOf(source[3])
  const targetLayer = layers.indexOf(target[3])
  if (sourceLayer === -1) {
    if (
      source.slice(3).join('/') === 'index.ts' &&
      target.slice(5).join('/') === 'index.ts'
    )
      return
    return 'MFE entry must import a public slice'
  }
  if (targetLayer === -1 || targetLayer < sourceLayer)
    return 'upward FSD dependency'
  if (sourceLayer === targetLayer && source[4] === target[4]) return
  if (sourceLayer === targetLayer && !['app', 'shared'].includes(source[3]))
    return 'same-layer slice dependency'
  if (target.slice(5).join('/') !== 'index.ts') return 'slice internal import'
}

function sources(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const filename = path.join(directory, entry.name)
    return entry.isDirectory()
      ? sources(filename)
      : /\.(ts|vue)$/.test(filename)
        ? [filename]
        : []
  })
}

function dependencies(filename) {
  const text = fs.readFileSync(filename, 'utf8')
  const code = filename.endsWith('.vue')
    ? [
        parse(text).descriptor.script?.content,
        parse(text).descriptor.scriptSetup?.content,
      ]
        .filter(Boolean)
        .join('\n')
    : text
  const source = ts.createSourceFile(
    filename,
    code,
    ts.ScriptTarget.Latest,
    true,
  )
  const imports = []
  function visit(node) {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      if (node.moduleSpecifier) imports.push(node.moduleSpecifier)
    }
    if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword
    ) {
      imports.push(node.arguments[0])
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return imports.map((node) => {
    if (!node || !ts.isStringLiteralLike(node))
      throw new Error(filename + ': dynamic import must be a literal')
    return node.text
  })
}

export function checkArchitecture(root = process.cwd()) {
  const files = sources(path.join(root, 'src'))
  const graph = new Map()
  for (const file of files) {
    const from = path.relative(root, file).split(path.sep).join('/')
    const edges = []
    for (const specifier of dependencies(file)) {
      if (!specifier.startsWith('.')) {
        // Only declared packages are valid bare imports; no bundler-only aliases.
        const packageName = specifier.startsWith('@')
          ? specifier.split('/').slice(0, 2).join('/')
          : specifier.split('/')[0]
        const packages = JSON.parse(
          fs.readFileSync(path.join(root, 'package.json'), 'utf8'),
        )
        if (
          !packages.dependencies?.[packageName] &&
          !packages.devDependencies?.[packageName]
        )
          throw new Error(from + ': unresolved alias/package ' + specifier)
        continue
      }
      const base = path.resolve(path.dirname(file), specifier)
      const target = [
        base,
        base + '.ts',
        base + '.vue',
        path.join(base, 'index.ts'),
      ].find(
        (candidate) =>
          fs.existsSync(candidate) && fs.statSync(candidate).isFile(),
      )
      if (!target) throw new Error(from + ': unresolved import ' + specifier)
      const to = path.relative(root, target).split(path.sep).join('/')
      const error = boundaryError(from, to)
      if (error) throw new Error(from + ' -> ' + to + ': ' + error)
      edges.push(to)
    }
    graph.set(from, edges)
  }
  const visited = new Set()
  const active = new Set()
  function visit(file) {
    if (active.has(file)) throw new Error('Circular dependency: ' + file)
    if (visited.has(file)) return
    active.add(file)
    for (const next of graph.get(file) ?? []) visit(next)
    active.delete(file)
    visited.add(file)
  }
  for (const file of graph.keys()) visit(file)
  return files.length
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  console.log('Architecture checked:', checkArchitecture(), 'files')
}
