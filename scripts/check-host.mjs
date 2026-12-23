/**
 * Host-side checks for the migrated diagnostics and cold archive. Uses a real
 * temporary DSH_HOME and real filesystem moves; never touches a user profile.
 */
import { mkdtemp, mkdir, writeFile, utimes, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { previewArchive, runArchive, listArchive, restoreArchive, ARCHIVE_DIRNAME } from '../lib/archiver.js'
import { runFullScan, readSessionMeta } from '../lib/scanner.js'
import { resolveDshHome, readConfig } from '../lib/config-store.js'
import { registerRoutes, ROUTE_PREFIX, FONT_FILES, OPTIONAL_WEBFONTS } from '../lib/host.js'
import { patchMathRenderer, wrapClientModules, MATH_CACHE_MARKER } from '../lib/render-perf.js'

let failures = 0
const check = (label, ok, detail = '') => {
  console.log((ok ? 'ok   ' : 'FAIL ') + label + (detail === '' ? '' : ' :: ' + detail))
  if (!ok) failures += 1
}
const exists = async (p) => { try { await stat(p); return true } catch { return false } }

const home = await mkdtemp(path.join(tmpdir(), 'dsh-chat-smooth-host-'))
try {
  const oldDir = path.join(home, 'sessions', 'ws-old', 'sess-old')
  const newDir = path.join(home, 'sessions', 'ws-new', 'sess-new')
  await mkdir(oldDir, { recursive: true })
  await mkdir(newDir, { recursive: true })
  await writeFile(path.join(oldDir, 'session.jsonl'), 'old session\n')
  await writeFile(path.join(newDir, 'session.jsonl'), 'new session\n')
  const oldDate = new Date(Date.now() - 40 * 86400000)
  await utimes(path.join(oldDir, 'session.jsonl'), oldDate, oldDate)
  await utimes(oldDir, oldDate, oldDate)
  await mkdir(path.join(home, 'storages', 'session_projcache', 'sessions'), { recursive: true })
  await writeFile(path.join(home, 'storages', 'session_projcache', 'sessions', 'sess-old.json'), JSON.stringify({
    record: { rows: { title: { val: '旧会话' }, subagent: { val: {} }, workingDirectory: { val: 'D:/proj' } } }
  }))

  const meta = await readSessionMeta(home, 'sess-old')
  check('scanner reads title and cwd from the projection cache', meta.title === '旧会话' && meta.cwd === 'D:/proj' && meta.isSubagent === false, JSON.stringify(meta))
  const report = await runFullScan(home)
  check('health scan counts both sessions', report.sessions.totalCount === 2, JSON.stringify(report.sessions))
  check('health scan reports storage totals', report.storages.totalFiles >= 1 && typeof report.storages.totalMB === 'number', JSON.stringify(report.storages))
  check('health scan returns warnings array', Array.isArray(report.warnings))

  const preview = await previewArchive(home, { minAgeDays: 30, exemptSessions: [] })
  check('archive preview selects only the old session', preview.ok === true && preview.selectedCount === 1 && preview.items[0].sessionId === 'sess-old', JSON.stringify(preview.items))
  check('archive preview skips the active session', preview.skipped.active === 1, JSON.stringify(preview.skipped))
  check('archive preview enriches title and workspace label', preview.items[0].title === '旧会话' && preview.items[0].workspaceLabel === 'D:/proj', JSON.stringify(preview.items[0]))

  const bad = await runArchive(home, [{ workspace: '..', sessionId: 'sess-old' }], {})
  check('archive rejects a traversal workspace', bad.failed[0]?.reason === 'invalid-segment' && await exists(oldDir), JSON.stringify(bad.failed))

  const run = await runArchive(home, preview.items, {})
  check('archive moves the selected session', run.ok === true && run.movedCount === 1 && !(await exists(oldDir)), JSON.stringify(run))
  const archivedDir = path.join(home, ARCHIVE_DIRNAME, 'ws-old', 'sess-old')
  check('archive destination exists and keeps the data', await exists(path.join(archivedDir, 'session.jsonl')))
  check('archive moves the projection cache beside it', await exists(path.join(home, ARCHIVE_DIRNAME, '_projcache', 'sess-old.json')))
  const index = JSON.parse(await readFile(path.join(home, 'storages', 'dsh-chat-smooth', 'archive-index.json'), 'utf8'))
  check('archive index records the moved session', index.entries.length === 1 && index.entries[0].title === '旧会话', JSON.stringify(index.entries))

  const listed = await listArchive(home, '旧')
  check('archive list finds the archived title', listed.totalCount === 1 && listed.matchedCount === 1 && listed.entries[0].sessionId === 'sess-old', JSON.stringify(listed))
  const restored = await restoreArchive(home, [{ workspace: 'ws-old', sessionId: 'sess-old' }], {})
  check('archive restore moves the session back', restored.ok === true && restored.restoredCount === 1 && await exists(oldDir), JSON.stringify(restored))
  check('archive restore restores the projection cache', await exists(path.join(home, 'storages', 'session_projcache', 'sessions', 'sess-old.json')))
  const after = await listArchive(home)
  check('archive index is empty after restore', after.totalCount === 0, JSON.stringify(after))

  const oldEnv = process.env.DSH_HOME
  process.env.DSH_HOME = home
  check('config resolves an explicit DSH_HOME', resolveDshHome(process.env) === path.resolve(home), resolveDshHome(process.env))
  if (oldEnv === undefined) delete process.env.DSH_HOME; else process.env.DSH_HOME = oldEnv
  const cfg = await readConfig(home)
  check('config defaults archive age to 30 days', cfg.ok === true && cfg.value.archiveMinAgeDays === 30, JSON.stringify(cfg.value))

  const routes = []
  const dispose = registerRoutes({ fetch: { register(definition) { routes.push(definition); return () => {} } } }, () => home, () => undefined, () => {})
  const names = routes.map((route) => route.path.slice(ROUTE_PREFIX.length + 1)).sort()
  const expectedNames = ['archive/list', 'archive/preview', 'archive/restore', 'archive/run', 'archive/sync-cache', 'scan', 'webfonts', ...Object.keys(FONT_FILES).map((file) => 'fonts/' + file)].sort()
  check('host registers scan, archive and font routes', JSON.stringify(names) === JSON.stringify(expectedNames), names.join(','))
  const scanRoute = routes.find((route) => route.path === ROUTE_PREFIX + '/scan')
  const response = await scanRoute.fetch(new Request('http://127.0.0.1/api/dsh-chat-smooth/scan'))
  const body = await response.json()
  check('host scan route returns a report', response.status === 200 && body.ok === true && body.report.sessions.totalCount === 2, JSON.stringify(body).slice(0, 160))
  const fontRoute = routes.find((route) => route.path === ROUTE_PREFIX + '/fonts/InterVariable.woff2')
  const fontResponse = await fontRoute.fetch(new Request('http://127.0.0.1/api/dsh-chat-smooth/fonts/InterVariable.woff2'))
  const fontBytes = new Uint8Array(await fontResponse.arrayBuffer())
  check('host serves the bundled Inter look-alike', fontResponse.status === 200 && fontResponse.headers.get('content-type') === 'font/woff2' && fontBytes.byteLength === 137260, String(fontBytes.byteLength))
  const headResponse = await fontRoute.fetch(new Request('http://127.0.0.1/api/dsh-chat-smooth/fonts/InterVariable.woff2', { method: 'HEAD' }))
  check('font route answers HEAD without a body', headResponse.status === 200 && (await headResponse.arrayBuffer()).byteLength === 0)
  const webfontsRoute = routes.find((route) => route.path === ROUTE_PREFIX + '/webfonts')
  const emptyFaces = await (await webfontsRoute.fetch(new Request('http://127.0.0.1/api/dsh-chat-smooth/webfonts'))).json()
  check('webfonts reports no optional faces when none were dropped in', emptyFaces.ok === true && Array.isArray(emptyFaces.faces) && emptyFaces.faces.length === 0, JSON.stringify(emptyFaces))
  const dropDir = path.join(home, 'dsh-claude-style', 'fonts')
  await mkdir(dropDir, { recursive: true })
  const optionalFile = OPTIONAL_WEBFONTS[0].file
  await writeFile(path.join(dropDir, optionalFile), Buffer.from([0, 1, 2, 3]))
  const faces = await (await webfontsRoute.fetch(new Request('http://127.0.0.1/api/dsh-chat-smooth/webfonts'))).json()
  check('webfonts reports an Anthropic face from the upstream drop point', faces.ok === true && faces.faces.includes(optionalFile), JSON.stringify(faces))
  const optionalRoute = routes.find((route) => route.path === ROUTE_PREFIX + '/fonts/' + optionalFile)
  const optionalResponse = await optionalRoute.fetch(new Request('http://127.0.0.1/api/dsh-chat-smooth/fonts/' + optionalFile))
  check('font route serves the user-dropped Anthropic face', optionalResponse.status === 200 && optionalResponse.headers.get('content-type') === 'font/ttf' && (await optionalResponse.arrayBuffer()).byteLength === 4)

  const mathFixture = [
    'function helper(){return 1}',
    'function renderTexToReact(value,displayMode){let html;try{html=katex.renderToString(value,{displayMode,throwOnError:true})}catch(error){try{html=katex.renderToString(value,{displayMode,strict:`ignore`,throwOnError:false})}catch{return(0,jsx.jsx)(`span`,{className:`katex-error`,children:value})}}return[...new DOMParser().parseFromString(html,`text/html`).body.childNodes].map(domToReact)}',
  ].join('\n')
  const patchedMath = patchMathRenderer(mathFixture)
  check('formula cache patch hits the rc3/rc4/rc5 KaTeX React renderer', patchedMath.applied && patchedMath.functionName === 'renderTexToReact' && patchedMath.code.includes(MATH_CACHE_MARKER), patchedMath.reason)
  check('formula cache patch keeps valid JavaScript and is idempotent', (() => { try { new Function(patchedMath.code); return true } catch { return false } })() && patchMathRenderer(patchedMath.code).reason === 'already-patched')
  check('formula cache patch falls back untouched when the anchor is missing', patchMathRenderer('function x(){}').applied === false && patchMathRenderer('function x(){}').code === 'function x(){}')
  let renders = 0
  const mathGlobal = {}
  const mathFn = new Function('katex', 'DOMParser', 'domToReact', 'jsx', 'globalThis', patchedMath.code + '\nreturn renderTexToReact;')(
    { renderToString: () => { renders += 1; return '<span>formula</span>' } },
    class Parser { constructor() { this.body = { childNodes: [{ nodeType: 3, textContent: 'math' }] } } parseFromString() { return this } },
    (node) => ({ node }),
    { jsx: (type, props) => ({ type, props }) },
    mathGlobal,
  )
  const firstMath = mathFn('x^2', false)
  const secondMath = mathFn('x^2', false)
  check('formula cache returns the same rendered tree and skips KaTeX on a hit', renders === 1 && firstMath === secondMath && mathGlobal.__DSH_MOTION_MATH_CACHE__.hits === 1 && mathGlobal.__DSH_MOTION_MATH_CACHE__.misses === 1, JSON.stringify(mathGlobal.__DSH_MOTION_MATH_CACHE__))
  const displayMath = mathFn('x^2', true)
  check('formula cache keys display and inline formulas separately', renders === 2 && displayMath !== firstMath && mathGlobal.__DSH_MOTION_MATH_CACHE__.misses === 2)

  const comboUrl = 'http://dsh.local/plugins/??@deepseek-ai/dsh-client-ui-primitives/client.js,dsh-chat-smooth/client.js&rev=abc'
  const rawBundle = mathFixture + '\nconst tail = 1;'
  const cm = {
    async fetchBundle(request) {
      const url = new URL(request.url)
      const map = url.pathname.endsWith('.map')
      return new Response(map ? '{}' : rawBundle, { status: 200, headers: { 'content-type': map ? 'application/json' : 'text/javascript; charset=utf-8', 'cache-control': 'public, max-age=31536000, immutable' } })
    },
  }
  const originalFetch = cm.fetchBundle
  const stopMath = wrapClientModules(cm, () => {})
  const comboResponse = await cm.fetchBundle(new Request(comboUrl))
  const comboBody = await comboResponse.text()
  check('formula cache wrapper patches the primitives combo response', comboResponse.status === 200 && comboBody.includes(MATH_CACHE_MARKER) && comboResponse.headers.get('cache-control') === 'no-store' && comboResponse.headers.get('etag') === null, comboResponse.headers.get('cache-control'))
  const otherUrl = 'http://dsh.local/plugins/??dsh-chat-smooth/client.js&rev=abc'
  const otherResponse = await cm.fetchBundle(new Request(otherUrl))
  check('formula cache wrapper leaves unrelated client bundles alone', (await otherResponse.text()) === rawBundle && otherResponse.headers.get('cache-control').includes('immutable'))
  const mapRequest = new Request('http://dsh.local/plugins/@deepseek-ai/dsh-client-ui-primitives/client.js.map?rev=abc')
  const mapResponse = await cm.fetchBundle(mapRequest)
  check('formula cache wrapper leaves source maps and non-JS untouched', mapResponse.headers.get('content-type') === 'application/json' && mapResponse.headers.get('cache-control').includes('immutable'))
  stopMath()
  check('formula cache wrapper restores the original fetchBundle on teardown', cm.fetchBundle === originalFetch)
  dispose()
} finally {
  await rm(home, { recursive: true, force: true })
}
console.log(failures === 0 ? 'host checks passed' : failures + ' check(s) failed')
process.exit(failures === 0 ? 0 : 1)
