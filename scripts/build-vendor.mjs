/**
 * Bundle the vendored half — `vendor/entry.ts` and the sources it reaches — into
 * one IIFE that `scripts/build.mjs` drops in front of this plugin's own
 * fragments.
 *
 * The copied sources are TypeScript modules that import each other through the
 * `@dsh-smooth-chat/*` alias and read one virtual module; a fragment bundle has
 * no module graph, so the graph is resolved and flattened here, once, and the
 * result is plain script the fragment bundle can call into.
 *
 * Two things are rewritten on the way through, both because this plugin already
 * owns them:
 *
 *   - the body stamp, so the copied rules hang on `data-dsh-motion-smooth`
 *     rather than a mark of their own;
 *   - the follow and hold marks, so a row pinned by the copied stylesheet reads
 *     the hold this plugin's scroll owner actually writes. The copied
 *     stylesheet pins the live row only while the follow stands and no reader
 *     holds the conversation; without this rewrite the pin would read a mark
 *     nothing writes and never apply, and the row would ride the column.
 */
import { build } from 'esbuild'
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const pkgDir = resolve(here, '..')
const vendorDir = join(pkgDir, 'vendor')
const srcDir = join(vendorDir, 'src')
const outFile = join(vendorDir, 'bundle.js')

const checkOnly = process.argv.includes('--check')

/** Resolve `@dsh-smooth-chat/<dir>/<rest>` to the copied source, extension optional. */
const packagePaths = {
  name: 'vendor-paths',
  setup(builder) {
    builder.onResolve({ filter: /^@dsh-smooth-chat\// }, (args) => {
      const rest = args.path.slice('@dsh-smooth-chat/'.length)
      const base = join(srcDir, rest)
      for (const candidate of [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts')]) {
        if (existsSync(candidate) && statSync(candidate).isFile()) return { path: candidate }
      }
      return { errors: [{ text: `build-vendor: no source for "${args.path}" under vendor/src` }] }
    })
  },
}

/**
 * The marks this plugin owns, applied to every copied sheet. Order matters: the
 * follow condition is folded away first, because after the stamp is renamed the
 * pair no longer reads as one selector.
 */
const MARK_REWRITES = [
  ['[data-dsh-smooth-chat][data-dsh-claude-chat-follow]', '[data-dsh-motion-smooth]'],
  ['[data-dsh-smooth-chat]', '[data-dsh-motion-smooth]'],
  ['[data-dsh-claude-motion="reduced"]', '[data-dsh-motion="reduced"]'],
  ['[data-dsh-claude-reader-hold]', '[data-dsh-motion-reader-hold]'],
  ['[data-dsh-claude-follow-hold]', '[data-dsh-motion-follow-hold]'],
]

function rewriteMarks(css) {
  let text = css
  for (const [from, to] of MARK_REWRITES) text = text.split(from).join(to)
  return text
}

/** Read a sheet the copied features name in their manifests. */
function sheet(relative) {
  return rewriteMarks(readFileSync(join(srcDir, relative), 'utf8'))
}

/** The token table, evaluated in an isolated scope so the build reads the same values the stylesheet writes. */
function motionTable() {
  const tokens = readFileSync(join(srcDir, 'theme/tokens.ts'), 'utf8')
  const literal = tokens.match(/export const MOTION = (\{[\s\S]*?\}) as const/)?.[1]
  if (literal === undefined) throw new Error('build-vendor: the MOTION table is not where vendor/src/theme/tokens.ts keeps it')
  return Function(`return (${literal})`)()
}

/** The sheets carried by the three vendored features, in the order the copied rules expect. */
function featureSheets() {
  const parts = []
  for (const name of ['motion.css', 'swapping-text.css']) parts.push(sheet(join('shared', name)))
  for (const dir of ['chat-wait', 'caret', 'chat-follow', 'home-ripple']) {
    const featureDir = join(srcDir, 'features', dir)
    for (const name of readdirSync(featureDir).sort()) {
      if (name.endsWith('.css')) parts.push(sheet(join('features', dir, name)))
    }
  }
  return parts
}

/** The values the copied client reads through its virtual module. */
function generatedValues() {
  const motion = motionTable()
  const tokenCss = `:root{${Object.entries(motion).map(([name, value]) => `${name}:${value}`).join(';')}}`
  return { MOTION: motion, STYLESHEET: [tokenCss, ...featureSheets()].join('\n') }
}

/** esbuild plugin: the virtual module the copied shared code imports. */
function generatedModule(values) {
  const contents = Object.entries(values)
    .map(([name, value]) => `export const ${name} = ${JSON.stringify(value)}`)
    .join('\n')
  return {
    name: 'generated',
    setup(builder) {
      builder.onResolve({ filter: /^virtual:dsh-smooth-chat\/generated$/ }, () => ({ path: 'generated', namespace: 'generated' }))
      builder.onLoad({ filter: /.*/, namespace: 'generated' }, () => ({ contents, loader: 'js' }))
    },
  }
}

const result = await build({
  bundle: true,
  write: false,
  logLevel: 'warning',
  target: 'es2022',
  platform: 'browser',
  format: 'iife',
  globalName: '__DSH_CHAT_SMOOTH_VENDOR__',
  entryPoints: [join(vendorDir, 'entry.ts')],
  plugins: [packagePaths, generatedModule(generatedValues())],
  loader: { '.css': 'text' },
})

const code = result.outputFiles[0].text

if (checkOnly) {
  // Parsing is the whole check: the fragment bundle inlines this text as script.
  new Function(code)
  console.log(`check ok: vendor bundle ${code.length} bytes`)
} else {
  writeFileSync(outFile, code, 'utf8')
  new Function(code)
  console.log(`built vendor/bundle.js: ${code.length} bytes`)
}
