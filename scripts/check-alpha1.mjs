/**
 * DSH 0.4.0-alpha.1 contract checks (source baseline: GitHub deepseek-ai/deepseek-harness
 * tag dsh-v0.4.0-alpha.1, commit e018ed8b99eca2bef24dcd5299146e4e9ab002c4).
 * Self-contained: fixtures below mirror the alpha.1 source shapes and run offline.
 */
import { readFile, access } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { registerRoutes, ROUTE_PREFIX } from '../lib/host.js'
import { patchMathRenderer, MATH_CACHE_MARKER } from '../lib/render-perf.js'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const pkg = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'))
const clientArtifact = await readFile(resolve(root, 'client.js'), 'utf8')
const vendorArtifact = await readFile(resolve(root, 'vendor', 'bundle.js'), 'utf8')
const settingsSource = await readFile(resolve(root, 'src', '91-settings.js'), 'utf8')
const scopeSource = await readFile(resolve(root, 'src', '00-scope.js'), 'utf8')

let failures = 0
const check = (label, ok, detail = '') => {
  console.log((ok ? 'ok   ' : 'FAIL ') + label + (detail === '' ? '' : ' :: ' + detail))
  if (!ok) failures += 1
}
const exists = async (p) => { try { await access(p); return true } catch { return false } }

// --- 1. engines.dsh range covers 0.4.0-alpha.1 (with includePrerelease: true) ---
function parseSemver(text) {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(String(text).trim())
  if (!m) return null
  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]), pre: m[4] === undefined ? [] : m[4].split('.') }
}
function cmpSemver(a, b) {
  for (const k of ['major', 'minor', 'patch']) { if (a[k] !== b[k]) return a[k] < b[k] ? -1 : 1 }
  if (a.pre.length === 0 && b.pre.length === 0) return 0
  if (a.pre.length === 0) return 1
  if (b.pre.length === 0) return -1
  for (let i = 0; i < Math.max(a.pre.length, b.pre.length); i++) {
    if (a.pre[i] === undefined) return -1
    if (b.pre[i] === undefined) return 1
    if (a.pre[i] === b.pre[i]) continue
    const an = /^\d+$/.test(a.pre[i]), bn = /^\d+$/.test(b.pre[i])
    if (an && bn) return Number(a.pre[i]) < Number(b.pre[i]) ? -1 : 1
    if (an !== bn) return an ? -1 : 1
    return a.pre[i] < b.pre[i] ? -1 : 1
  }
  return 0
}
function satisfiesRange(version, range) {
  const v = parseSemver(version)
  if (!v || !String(range).includes('<0.5.0') || !String(range).includes('>=0.3.0-alpha.1')) return false
  return cmpSemver(v, parseSemver('0.3.0-alpha.1')) >= 0 && cmpSemver(v, parseSemver('0.5.0')) < 0
}
// Under includePrerelease a 0.5.0 prerelease sorts below 0.5.0 and is admitted by '<0.5.0';
// the stable 0.5.0 is the first version the range excludes.
check('engines.dsh range admits 0.4.0-alpha.1 and still covers rc.3-rc.5, excluding <0.3 and >=0.5.0',
  satisfiesRange('0.4.0-alpha.1', pkg.engines.dsh) && satisfiesRange('0.3.0-rc.3', pkg.engines.dsh) && satisfiesRange('0.3.0-rc.5', pkg.engines.dsh)
  && !satisfiesRange('0.2.3', pkg.engines.dsh) && !satisfiesRange('0.5.0', pkg.engines.dsh), pkg.engines.dsh)
check('dsh.client manifest keeps the four host package edges present in alpha.1',
  JSON.stringify(pkg.dsh.client.inject) === JSON.stringify([
    '@deepseek-ai/dsh-client-ui-conversation',
    '@deepseek-ai/dsh-client-ui-chat',
    '@deepseek-ai/dsh-client-ui-settings-general',
    '@deepseek-ai/dsh-api-session-controller',
  ]) && pkg.dsh.client.immediately === true)

// --- 2. chat-wait reads running tool calls from snapshot.nodes when legacy was removed ---
const vendor = new Function(vendorArtifact + '; return __DSH_CHAT_SMOOTH_VENDOR__;')()
function alpha1ToolRoot(callId, name, args, turn = 1, anchorSeqOffset = 0) {
  void anchorSeqOffset
  // Real alpha.1 StartedToolCall has no `kind` field (isRunningTool is !('kind' in root)).
  return { phase: 'start', callId, name, turn, step: 1, time: 1000, args: null, subCalls: [], argsRaw: JSON.stringify(args) }
}
function node(key, anchorSeq, root, visibility = 'visible') {
  return { key, kind: 'tool-call', anchorSeq, visibility, data: { root } }
}
function alpha1Snapshot(nodesList) {
  return {
    timeline: { turns: new Map([[1, { turn: 1, status: 'open', steps: [] }]]) },
    nodes: { values: () => nodesList },
  }
}
{
  const bashRoot = alpha1ToolRoot('c-bash', 'bash', { command: 'npm run build\n  --verbose' })
  const pwshRoot = alpha1ToolRoot('c-pwsh', 'pwsh', { command: 'Get-ChildItem\n  -Force' })
  const settled = { kind: 'tool-result', callId: 'c-done', name: 'edit', turn: 1, time: 900, args: {} }
  const hiddenBash = alpha1ToolRoot('c-hidden', 'pwsh', { command: 'hidden-cmd' })
  const otherTurn = alpha1ToolRoot('c-turn2', 'edit', { file_path: 'b.ts' }, 2)
  // Store values() is unordered; anchorSeq 10 (bash) precedes 30 (pwsh), others are ignored.
  const snapshot = alpha1Snapshot([
    node('k-settled', 25, settled),
    node('k-pwsh', 30, pwshRoot),
    node('k-hidden', 40, hiddenBash, 'hidden'),
    node('k-bash', 10, bashRoot),
    node('k-turn2', 50, otherTurn),
    { key: 'k-other-kind', kind: 'assistant-step', anchorSeq: 60, visibility: 'visible', data: {} },
  ])
  const turn = snapshot.timeline.turns.get(1)
  const choice = vendor.activityChoice(snapshot, turn, true)
  check('alpha.1 (no legacy) picks the last anchorSeq in-flight tool root of the open turn and maps pwsh to code',
    choice.state === 'code' && choice.words !== null && choice.words.text === 'Get-ChildItem', JSON.stringify(choice))
  const earlySnapshot = alpha1Snapshot([node('k-pwsh', 5, pwshRoot), node('k-bash', 15, bashRoot)])
  const earlyChoice = vendor.activityChoice(earlySnapshot, turn, true)
  check('alpha.1 anchorSeq ordering beats store insertion order for concurrent roots',
    earlyChoice.state === 'code' && earlyChoice.words !== null && earlyChoice.words.text === 'npm run build', JSON.stringify(earlyChoice))
  const settledOnly = alpha1Snapshot([node('k-settled', 25, settled)])
  const settledChoice = vendor.activityChoice(settledOnly, turn, true)
  check('alpha.1 settled tool-result roots (kind present) are not mistaken for running calls',
    settledChoice.words === null && settledChoice.state === 'think', JSON.stringify(settledChoice))
  const legacyPreferred = { ...snapshot, legacy: { runningCalls: [alpha1ToolRoot('c-read', 'read', { path: 'a.ts' })] } }
  legacyPreferred.legacy.runningCalls[0].turn = 1
  const legacyChoice = vendor.activityChoice(legacyPreferred, turn, true)
  check('rc.3-rc.5 snapshots with legacy.runningCalls still use legacy first',
    legacyChoice.state === 'read', JSON.stringify(legacyChoice))
}

// --- 3. formula cache hits alpha.1 KaTeX source after host-like build ---
const directShape = 'function renderTexToReact(value,displayMode){let html;try{html=katex.renderToString(value,{displayMode,throwOnError:!0})}catch(error){try{html=katex.renderToString(value,{displayMode,strict:"ignore",throwOnError:!1})}catch{return jsx("span",{className:"katex-error",style:{color:"#cc0000"},title:String(error),children:value})}}return[...new DOMParser().parseFromString(html,"text/html").body.childNodes].map(domToReact)}'
for (const [label, src] of [
  ['alpha.1 host-like minified shape', directShape],
  ['CJS .default interop shape', directShape.replaceAll('katex.renderToString', 'katex.default.renderToString')],
]) {
  const patched = patchMathRenderer(src)
  let calls = 0
  const sandbox = {}
  const katexStub = label.includes('CJS')
    ? { default: { renderToString: (v) => { calls += 1; return '<span>' + v + '</span>' } } }
    : { renderToString: (v) => { calls += 1; return '<span>' + v + '</span>' } }
  const fn = patched.applied
    ? new Function('katex', 'DOMParser', 'domToReact', 'jsx', 'globalThis', patched.code + '\nreturn renderTexToReact;')(
        katexStub,
        class P { constructor() { this.body = { childNodes: [1] } } parseFromString() { return this } },
        (x) => ({ x }), (t, p) => ({ t, p }), sandbox,
      )
    : null
  if (fn) { fn('a+b', false); fn('a+b', false) }
  check('formula cache patches and caches ' + label, patched.applied && patched.code.includes(MATH_CACHE_MARKER) && calls === 1, patched.reason + ' calls=' + calls)
}
// esbuild-style minified shape: one-letter identifiers and the nested catch fallback.
const hostLikeCode = 'function R(e,t){let n;try{n=k.renderToString(e,{displayMode:t,throwOnError:!0})}catch(r){try{n=k.renderToString(e,{displayMode:t,strict:"ignore",throwOnError:!1})}catch{return jsx("span",{className:"katex-error",style:{color:"#cc0000"},title:String(r),children:e})}}return[...new DOMParser().parseFromString(n,"text/html").body.childNodes].map(O)}'
{
  const patched = patchMathRenderer(hostLikeCode)
  check('esbuild-style alpha.1 katex.tsx bundle shape patches cleanly', patched.applied && patched.code.includes(MATH_CACHE_MARKER), patched.reason)
}

// --- 4. audited-out modules are gone; read-only scan and fonts remain ---
check('lazyMedia and cold archiver source files are deleted',
  !(await exists(resolve(root, 'src', '92-lazy-media.js'))) && !(await exists(resolve(root, 'lib', 'archiver.js'))))
check('built client carries no lazyMedia marker or cold-archive route strings',
  !clientArtifact.includes('data-dsh-motion-lazy-media') && !clientArtifact.includes('archive/preview') && !clientArtifact.includes('archive/run'))
check('DEFAULT_PREFS has no lazyMedia key and keeps pure-CSS longChatRender',
  !/^\s*lazyMedia:/m.test(scopeSource) && /^\s*longChatRender:\s*true/m.test(scopeSource))
check('settings page has no lazyMedia row and uses an existing theme focus token',
  !settingsSource.includes("boolRow('lazyMedia'") && !settingsSource.includes('dsw-alias-border-focus') && settingsSource.includes('--dsw-focus-ring-color'))
{
  const routes = []
  const dispose = registerRoutes({ fetch: { register(def) { routes.push(def); return () => {} } } }, () => '/tmp/nonexistent-home', () => {})
  const names = routes.map(r => r.path.slice(ROUTE_PREFIX.length + 1))
  check('host routes are read-only scan/webfonts/fonts only (zero archive routes, zero POST handlers)',
    names.includes('scan') && names.includes('webfonts') && names.some(n => n.startsWith('fonts/'))
    && names.every(n => !n.startsWith('archive')) && routes.every(r => r.methods.every(m => m === 'GET' || m === 'HEAD')),
    names.join(','))
  dispose()
}

console.log(failures === 0 ? 'alpha.1 contract checks passed' : failures + ' check(s) failed')
process.exit(failures === 0 ? 0 : 1)