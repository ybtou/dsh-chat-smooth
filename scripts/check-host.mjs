/**
 * Host-side checks for the migrated diagnostics and cold archive. Uses a real
 * temporary DSH_HOME and real filesystem moves; never touches a user profile.
 */
import { mkdtemp, mkdir, writeFile, utimes, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { Script } from 'node:vm'
import { previewArchive, runArchive, listArchive, restoreArchive, ARCHIVE_DIRNAME } from '../lib/archiver.js'
import { runFullScan, readSessionMeta, scanSessions, scanProfileEnvironment, profileCandidateNames } from '../lib/scanner.js'
import { resolveDshHome, readConfig, configFilePath } from '../lib/config-store.js'
import { registerRoutes, ROUTE_PREFIX, FONT_FILES, OPTIONAL_WEBFONTS } from '../lib/host.js'
import { patchMathRenderer, wrapClientModules, MATH_CACHE_MARKER } from '../lib/render-perf.js'

let failures = 0
const check = (label, ok, detail = '') => {
  console.log((ok ? 'ok   ' : 'FAIL ') + label + (detail === '' ? '' : ' :: ' + detail))
  if (!ok) failures += 1
}
const exists = async (p) => { try { await stat(p); return true } catch { return false } }
const compiles = (code) => { try { new Script(code); return true } catch { return false } }
const makeMathHarness = (code, renderToString) => {
  const sandbox = {}
  let katexCalls = 0
  const fn = new Function(
    'katex', 'DOMParser', 'domToReact', 'jsx', 'react_jsx_runtime', 'globalThis',
    code + '\nreturn renderTexToReact;',
  )(
    { renderToString: (...args) => { katexCalls += 1; return renderToString(...args) } },
    class Parser { constructor() { this.body = { childNodes: [{ nodeType: 3, textContent: 'math' }] } } parseFromString() { return this } },
    (node) => ({ node }),
    { jsx: (type, props) => ({ type, props }) },
    { jsx: (type, props) => ({ type, props }) },
    sandbox,
  )
  return { fn, sandbox, calls: () => katexCalls }
}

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

  const scanNormal = await scanSessions(home)
  const scanEarly = await scanSessions('relative/not-absolute')
  check('scanner normal and early-return branches share top-level and bucket keys',
    JSON.stringify(Object.keys(scanNormal).sort()) === JSON.stringify(Object.keys(scanEarly).sort()) &&
    JSON.stringify(Object.keys(scanNormal.buckets).sort()) === JSON.stringify(Object.keys(scanEarly.buckets).sort()) &&
    typeof scanNormal.totalBytes === 'number' && typeof scanEarly.totalBytes === 'number' &&
    Array.isArray(scanNormal.topHeavy) && Array.isArray(scanNormal.topLargest) &&
    scanNormal.buckets.between7And30d !== undefined && scanEarly.buckets.between7And30d !== undefined,
    JSON.stringify({ normal: Object.keys(scanNormal).sort(), early: Object.keys(scanEarly).sort() }))

  const profHome = path.join(home, 'profile-env-home')
  await mkdir(path.join(profHome, 'profiles', 'desktop'), { recursive: true })
  await mkdir(path.join(profHome, 'profiles', 'custom-prof'), { recursive: true })
  await writeFile(path.join(profHome, 'profiles', 'desktop', 'package.json'), JSON.stringify({ name: 'desktop' }))
  await writeFile(path.join(profHome, 'profiles', 'custom-prof', 'package.json'), JSON.stringify({ name: 'custom-prof' }))
  const profDefault = await scanProfileEnvironment(profHome, { env: {} })
  const profEnv = await scanProfileEnvironment(profHome, { env: { DSH_PROFILE: 'custom-prof' } })
  check('profile environment prefers DSH_PROFILE and falls back to desktop',
    profDefault.profileName === 'desktop' && profEnv.profileName === 'custom-prof' &&
    profileCandidateNames({ DSH_PROFILE: 'web' })[0] === 'web' && profileCandidateNames({ DSH_PROFILE: ' ' })[0] === 'desktop',
    JSON.stringify({ default: profDefault.profileName, env: profEnv.profileName }))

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

  const atomicHome = path.join(home, 'atomic-home')
  const failSrc = path.join(atomicHome, 'sessions', 'ws-a', 'sess-fail')
  const failDst = path.join(atomicHome, ARCHIVE_DIRNAME, 'ws-a', 'sess-fail')
  await mkdir(failSrc, { recursive: true })
  await mkdir(path.dirname(failDst), { recursive: true })
  await writeFile(path.join(failSrc, 'session.jsonl'), 'keep me\n')
  await writeFile(path.join(path.dirname(failDst), '..', 'blocker-note'), '')
  await rm(path.dirname(failDst), { recursive: true, force: true })
  await writeFile(path.dirname(failDst), 'regular file blocking destination parent directory\n')
  await utimes(path.join(failSrc, 'session.jsonl'), oldDate, oldDate)
  await utimes(failSrc, oldDate, oldDate)
  const detachCalls = []
  const registryMock = {
    archivedSessionIds: ['sess-fail'],
    list() {
      return [{ id: 'ws-uuid-a', sessionIds: ['sess-fail'], async detachSession(id) { detachCalls.push(['detachSession', id]) } }]
    },
    async unarchiveSession(id) { detachCalls.push(['unarchiveSession', id]) },
  }
  const failRun = await runArchive(atomicHome, [{ workspace: 'ws-a', sessionId: 'sess-fail' }], { workspaceRegistry: registryMock })
  check('failed archive move never detaches registry and keeps source on disk',
    failRun.movedCount === 0 && failRun.failedCount === 1 && failRun.failed[0].reason !== 'already-archived' && detachCalls.length === 0 &&
    await exists(path.join(failSrc, 'session.jsonl')),
    JSON.stringify({ failRun, detachCalls }))

  const conc1Src = path.join(atomicHome, 'sessions', 'ws-c1', 'sess-c1')
  const conc2Src = path.join(atomicHome, 'sessions', 'ws-c2', 'sess-c2')
  await mkdir(conc1Src, { recursive: true })
  await mkdir(conc2Src, { recursive: true })
  await writeFile(path.join(conc1Src, 'session.jsonl'), 'c1\n')
  await writeFile(path.join(conc2Src, 'session.jsonl'), 'c2\n')
  await utimes(path.join(conc1Src, 'session.jsonl'), oldDate, oldDate)
  await utimes(path.join(conc2Src, 'session.jsonl'), oldDate, oldDate)
  await utimes(conc1Src, oldDate, oldDate)
  await utimes(conc2Src, oldDate, oldDate)
  const [concA, concB] = await Promise.all([
    runArchive(atomicHome, [{ workspace: 'ws-c1', sessionId: 'sess-c1' }], {}),
    runArchive(atomicHome, [{ workspace: 'ws-c2', sessionId: 'sess-c2' }], {}),
  ])
  const concIndex = JSON.parse(await readFile(path.join(atomicHome, 'storages', 'dsh-chat-smooth', 'archive-index.json'), 'utf8'))
  const concKeys = concIndex.entries.map((e) => e.workspace + '/' + e.sessionId).sort()
  check('concurrent archive runs both persist in archive-index.json',
    concA.movedCount === 1 && concB.movedCount === 1 && JSON.stringify(concKeys) === JSON.stringify(['ws-c1/sess-c1', 'ws-c2/sess-c2']),
    JSON.stringify(concKeys))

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

  const corruptHome = path.join(home, 'corrupt-cfg-home')
  const corruptSessDir = path.join(corruptHome, 'sessions', 'ws-cfg', 'sess-cfg')
  await mkdir(corruptSessDir, { recursive: true })
  await writeFile(path.join(corruptSessDir, 'session.jsonl'), 'protected session\n')
  await utimes(path.join(corruptSessDir, 'session.jsonl'), oldDate, oldDate)
  await utimes(corruptSessDir, oldDate, oldDate)
  const cfgPath = configFilePath(corruptHome)
  await mkdir(path.dirname(cfgPath), { recursive: true })
  await writeFile(cfgPath, '{"version":1,"exemptSessions":["sess-cfg"],')
  const corruptRead = await readConfig(corruptHome)
  check('corrupt config file yields readConfig ok:false', corruptRead.ok === false, JSON.stringify(corruptRead))
  const cfgRoutes = []
  const disposeCfg = registerRoutes({ fetch: { register(definition) { cfgRoutes.push(definition); return () => {} } } }, () => corruptHome, () => undefined, () => {})
  const previewRoute = cfgRoutes.find((r) => r.path === ROUTE_PREFIX + '/archive/preview')
  const runRoute = cfgRoutes.find((r) => r.path === ROUTE_PREFIX + '/archive/run')
  const previewBad = await previewRoute.fetch(new Request('http://127.0.0.1' + ROUTE_PREFIX + '/archive/preview', { method: 'POST', body: '{}' }))
  const previewBadJson = await previewBad.json()
  const runBad = await runRoute.fetch(new Request('http://127.0.0.1' + ROUTE_PREFIX + '/archive/run', { method: 'POST', body: JSON.stringify({ items: [{ workspace: 'ws-cfg', sessionId: 'sess-cfg' }] }) }))
  const runBadJson = await runBad.json()
  const corruptDst = path.join(corruptHome, ARCHIVE_DIRNAME, 'ws-cfg', 'sess-cfg')
  check('corrupt config rejects archive/preview and archive/run with 500 config-invalid',
    previewBad.status === 500 && previewBadJson.reason === 'config-invalid' && runBad.status === 500 && runBadJson.reason === 'config-invalid',
    JSON.stringify({ previewBad: previewBad.status, previewBadJson, runBad: runBad.status, runBadJson }))
  check('corrupt config leaves source session directory untouched on disk', await exists(path.join(corruptSessDir, 'session.jsonl')) && !(await exists(corruptDst)))
  await rm(cfgPath, { force: true })
  const runGood = await runRoute.fetch(new Request('http://127.0.0.1' + ROUTE_PREFIX + '/archive/run', { method: 'POST', body: JSON.stringify({ items: [{ workspace: 'ws-cfg', sessionId: 'sess-cfg' }] }) }))
  const runGoodJson = await runGood.json()
  check('archive/run works normally after corrupt config is removed (missing config defaults ok)',
    runGood.status === 200 && runGoodJson.ok === true && runGoodJson.movedCount === 1 && !(await exists(corruptSessDir)) && await exists(corruptDst),
    JSON.stringify({ status: runGood.status, runGoodJson }))
  disposeCfg()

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
  check('formula cache patch keeps valid JavaScript and is idempotent', compiles(patchedMath.code) && patchMathRenderer(patchedMath.code).reason === 'already-patched')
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

  const lruPatched = patchMathRenderer(mathFixture, { maxEntries: 2 })
  const lru = makeMathHarness(lruPatched.code, (v) => `<span>${v}</span>`)
  lru.fn('A', false)
  lru.fn('B', false)
  lru.fn('A', false)
  lru.fn('C', false)
  const statsAfterC = { ...lru.sandbox.__DSH_MOTION_MATH_CACHE__ }
  delete statsAfterC.cache
  const callsBeforeA = lru.calls()
  lru.fn('A', false)
  const aStillHit = lru.calls() === callsBeforeA
  lru.fn('B', false)
  const bWasEvicted = lru.calls() === callsBeforeA + 1
  const lruStats = lru.sandbox.__DSH_MOTION_MATH_CACHE__
  check('formula cache LRU refreshes hits and evicts the least recently used entry with maxEntries:2',
    lruPatched.applied && compiles(lruPatched.code) && statsAfterC.max === 2 && statsAfterC.evictions === 1 && aStillHit && bWasEvicted,
    JSON.stringify({ max: lruStats.max, evictions: lruStats.evictions, hits: lruStats.hits, misses: lruStats.misses, aStillHit, bWasEvicted }))

  const realCatchFixture = 'function renderTexToReact(value,displayMode){let html;try{html=katex.renderToString(value,{displayMode,strict:`ignore`,throwOnError:false})}catch(error){try{html=katex.renderToString(value,{displayMode,strict:`ignore`,throwOnError:false})}catch{return(0,react_jsx_runtime.jsx)(`span`,{className:`katex-error`,style:{color:`#cc0000`},title:String(error),children:value})}}return[...new DOMParser().parseFromString(html,`text/html`).body.childNodes].map(domToReact)}'
  for (const [label, fixture] of [['fixture', mathFixture], ['real catch(error) shape', realCatchFixture]]) {
    const errPatched = patchMathRenderer(fixture)
    const errH = makeMathHarness(errPatched.code, () => { throw new Error('bad latex (unclosed') })
    const r1 = errH.fn('\\frac{1}{', false)
    const afterFirst = errH.calls()
    const r2 = errH.fn('\\frac{1}{', false)
    const s = errH.sandbox.__DSH_MOTION_MATH_CACHE__
    check('error formula result is cached and skips KaTeX on second render (' + label + ')',
      errPatched.applied && compiles(errPatched.code) && afterFirst >= 1 && errH.calls() === afterFirst && r1 === r2 && r1.type === 'span' && r1.props.className === 'katex-error' && s.hits === 1 && s.misses === 1,
      JSON.stringify({ afterFirst, afterSecond: errH.calls(), hits: s.hits, misses: s.misses }))
  }
  const nonMatchingCatch = patchMathRenderer(mathFixture.replace('catch{return(0,jsx.jsx)(', 'catch{throw(0,jsx.jsx)('))
  check('error catch shape mismatch degrades to normal tail cache without failing patch',
    nonMatchingCatch.applied === true && compiles(nonMatchingCatch.code))

  const comboUrl = 'http://dsh.local/plugins/??@deepseek-ai/dsh-client-ui-primitives/client.js,dsh-chat-smooth/client.js&rev=abc'
  const rawBundle = mathFixture + '\nconst tail = 1;'
  let underlyingBundleCalls = 0
  const upstream304 = new Response(null, { status: 304, headers: { etag: '"upstream-other"' } })
  const cm = {
    async fetchBundle(request) {
      const url = new URL(request.url)
      const map = url.pathname.endsWith('.map')
      if (!map) underlyingBundleCalls += 1
      if (request.headers.get('x-test-upstream-304') === '1') return upstream304
      return new Response(map ? '{}' : rawBundle, { status: 200, headers: { 'content-type': map ? 'application/json' : 'text/javascript; charset=utf-8', 'cache-control': 'public, max-age=31536000, immutable', etag: '"orig-etag"' } })
    },
  }
  const originalFetch = cm.fetchBundle
  const wrapperWarnings = []
  const stopMath = wrapClientModules(cm, (...args) => wrapperWarnings.push(args.join(' ')))
  const comboResponse = await cm.fetchBundle(new Request(comboUrl))
  const comboBody = await comboResponse.text()
  const comboEtag = comboResponse.headers.get('etag')
  check('formula cache wrapper patches the primitives combo response with immutable cache-control and strong etag',
    comboResponse.status === 200 && comboBody.includes(MATH_CACHE_MARKER) && (comboResponse.headers.get('cache-control') || '').includes('immutable') && Boolean(comboEtag) && comboEtag.startsWith('"dsh-math-v1-'),
    JSON.stringify({ cc: comboResponse.headers.get('cache-control'), etag: comboEtag }))
  const callsBefore304 = underlyingBundleCalls
  const notModified = await cm.fetchBundle(new Request(comboUrl, { headers: { 'if-none-match': comboEtag } }))
  const notModifiedBody = await notModified.text()
  check('formula cache wrapper answers matching if-none-match with 304 without calling fetchBundle',
    notModified.status === 304 && notModifiedBody === '' && underlyingBundleCalls === callsBefore304 && notModified.headers.get('etag') === comboEtag,
    JSON.stringify({ status: notModified.status, underlyingBundleCalls, callsBefore304 }))
  const passthrough304 = await cm.fetchBundle(new Request(comboUrl, { headers: { 'x-test-upstream-304': '1' } }))
  check('formula cache wrapper passes through response with null body untouched', passthrough304 === upstream304)
  const headBundle = await cm.fetchBundle(new Request(comboUrl, { method: 'HEAD' }))
  check('formula cache wrapper does not patch HEAD requests', headBundle.headers.get('etag') === '"orig-etag"')
  const otherUrl = 'http://dsh.local/plugins/??dsh-chat-smooth/client.js&rev=abc'
  const otherResponse = await cm.fetchBundle(new Request(otherUrl))
  check('formula cache wrapper leaves unrelated client bundles alone', (await otherResponse.text()) === rawBundle && otherResponse.headers.get('cache-control').includes('immutable'))
  const mapRequest = new Request('http://dsh.local/plugins/@deepseek-ai/dsh-client-ui-primitives/client.js.map?rev=abc')
  const mapResponse = await cm.fetchBundle(mapRequest)
  check('formula cache wrapper leaves source maps and non-JS untouched', mapResponse.headers.get('content-type') === 'application/json' && mapResponse.headers.get('cache-control').includes('immutable'))

  const brokenPatchInput = mathFixture.replace('function renderTexToReact', 'const holder = { fn: function renderTexToReact') + '\n};'
  const directBroken = patchMathRenderer(brokenPatchInput)
  check('test fixture produces a patch that fails vm.Script compilation', directBroken.applied === true && !compiles(directBroken.code))
  const cmBroken = {
    async fetchBundle() {
      return new Response(brokenPatchInput, { status: 200, headers: { 'content-type': 'text/javascript; charset=utf-8', etag: '"orig-broken"' } })
    },
  }
  const brokenWarnings = []
  const stopBroken = wrapClientModules(cmBroken, (...args) => brokenWarnings.push(args.join(' ')))
  const brokenResp1 = await cmBroken.fetchBundle(new Request(comboUrl))
  const brokenText1 = await brokenResp1.text()
  const brokenResp2 = await cmBroken.fetchBundle(new Request(comboUrl))
  const brokenText2 = await brokenResp2.text()
  check('wrapper vm.Script gate blocks syntax-corrupted patch and warns once',
    brokenText1 === brokenPatchInput && brokenText2 === brokenPatchInput && !brokenText1.includes(MATH_CACHE_MARKER) && brokenWarnings.filter((w) => w.includes('invalid JavaScript')).length === 1,
    JSON.stringify(brokenWarnings))
  stopBroken()
  stopMath()
  check('formula cache wrapper restores the original fetchBundle on teardown', cm.fetchBundle === originalFetch)
  dispose()
} finally {
  await rm(home, { recursive: true, force: true })
}
console.log(failures === 0 ? 'host checks passed' : failures + ' check(s) failed')
process.exit(failures === 0 ? 0 : 1)