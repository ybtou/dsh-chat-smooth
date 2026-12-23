/**
 * Long-conversation render saving, code-block deferral and session-list gate
 * checks, shaped after DSH 0.3.0-rc.3 (originally rc.2). The built client artifact is loaded
 * against a small DOM; real timers drive the idle scheduler and gate flush.
 */
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const artifact = await readFile(resolve(here, '..', 'client.js'), 'utf8')

// ---------------------------------------------------------------------------
// A small DOM: enough of Element / querySelector / computed style for the
// selectors this bundle actually reads. Not a browser, but the engine runs for
// real against it, including its batch measurements and ResizeObserver path.
// ---------------------------------------------------------------------------

function parseSelector(selector) {
  const groups = []
  let buf = ''
  let depth = 0
  let quote = null
  for (const ch of selector) {
    if (quote !== null) {
      buf += ch
      if (ch === quote) quote = null
      continue
    }
    if (ch === '"' || ch === "'") { quote = ch; buf += ch; continue }
    if (ch === '[') depth += 1
    if (ch === ']') depth -= 1
    if (ch === ',' && depth === 0) { groups.push(buf); buf = ''; continue }
    buf += ch
  }
  if (buf.trim() !== '') groups.push(buf)
  return groups.map(parseComplex)
}

function parseComplex(text) {
  const steps = []
  let buf = ''
  let depth = 0
  let quote = null
  let comb = ' '
  const push = () => {
    if (buf.trim() === '') return
    steps.push({ part: buf.trim(), comb })
    buf = ''
    comb = ' '
  }
  for (const ch of text.trim()) {
    if (quote !== null) {
      buf += ch
      if (ch === quote) quote = null
      continue
    }
    if (ch === '"' || ch === "'") { quote = ch; buf += ch; continue }
    if (ch === '[') depth += 1
    if (ch === ']') depth -= 1
    if (depth === 0 && ch === '>') { push(); comb = '>'; continue }
    if (depth === 0 && (ch === ' ' || ch === '\t' || ch === '\n')) { push(); continue }
    buf += ch
  }
  push()
  return steps
}

function matchSimple(el, part) {
  if (el === null || el.nodeType !== 1) return false
  let rest = part.trim()
  if (rest === '*') return true
  const tag = /^[a-zA-Z][\w-]*/.exec(rest)
  if (tag !== null) {
    if (el.tagName !== tag[0].toUpperCase()) return false
    rest = rest.slice(tag[0].length)
  }
  while (rest.length > 0) {
    if (rest[0] === '.') {
      const m = /^\.([\w-]+)/.exec(rest)
      if (m === null) return false
      const classes = (el.className || '').split(/\s+/)
      if (!classes.includes(m[1])) return false
      rest = rest.slice(m[0].length)
      continue
    }
    if (rest[0] === '[') {
      const end = rest.indexOf(']')
      if (end < 0) return false
      const inner = rest.slice(1, end)
      const eq = inner.indexOf('=')
      if (eq < 0) {
        if (!el.hasAttribute(inner.trim())) return false
      } else {
        const name = inner.slice(0, eq).trim()
        let value = inner.slice(eq + 1).trim()
        if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1)
        if (el.getAttribute(name) !== value) return false
      }
      rest = rest.slice(end + 1)
      continue
    }
    return false
  }
  return true
}

function matchesSteps(el, steps) {
  let i = steps.length - 1
  let node = el
  if (i < 0 || !matchSimple(node, steps[i].part)) return false
  while (i > 0) {
    const comb = steps[i].comb
    node = node.parentElement
    if (node === null) return false
    if (comb === '>') {
      i -= 1
      if (!matchSimple(node, steps[i].part)) return false
    } else {
      while (node !== null && !matchSimple(node, steps[i - 1].part)) node = node.parentElement
      if (node === null) return false
      i -= 1
    }
  }
  return true
}

function allDescendants(root) {
  const out = []
  const walk = (node) => {
    for (const child of node.children) {
      out.push(child)
      walk(child)
    }
  }
  walk(root)
  return out
}

function queryAll(root, selector, includeSelf) {
  const groups = parseSelector(selector)
  const nodes = allDescendants(root)
  if (includeSelf && root.nodeType === 1) nodes.unshift(root)
  const out = []
  for (const node of nodes) {
    for (const steps of groups) {
      if (matchesSteps(node, steps)) { out.push(node); break }
    }
  }
  return out
}

function makeStyle() {
  const values = new Map()
  return {
    setProperty(k, v) { values.set(k, String(v)); this[k] = String(v) },
    getPropertyValue(k) { return values.has(k) ? values.get(k) : '' },
    removeProperty(k) { values.delete(k); delete this[k] },
  }
}

function computedFor(el) {
  return {
    display: el.tagName === 'SPAN' ? 'inline' : 'block',
    visibility: 'visible', position: 'static',
    paddingTop: '0px', paddingBottom: '0px', paddingLeft: '0px', paddingRight: '0px',
    borderTopWidth: '0px', borderBottomWidth: '0px', borderLeftWidth: '0px', borderRightWidth: '0px',
    overflowY: 'visible', overflow: 'visible',
  }
}

class FakeElement {
  constructor(tag) {
    this.nodeType = 1
    this.tagName = tag.toUpperCase()
    this.children = []
    this.childNodes = this.children
    this.parentElement = null
    this.attributes = new Map()
    this.style = makeStyle()
    this.isConnected = true
    this.isContentEditable = false
    this.className = ''
    this.computed = null
    this.rect = { left: 0, top: 0, width: 640, height: 0, right: 640, bottom: 0 }
  }
  get offsetHeight() { return this.rect.height }
  get clientWidth() { return this.rect.width }
  get lastElementChild() { return this.children.length === 0 ? null : this.children[this.children.length - 1] }
  get childElementCount() { return this.children.length }
  setRect(height, top, width) {
    this.rect = { left: 0, top: top || 0, width: width || 640, height, right: width || 640, bottom: (top || 0) + height }
    return this
  }
  appendChild(child) {
    if (child.parentElement !== null) child.parentElement.removeChild(child)
    child.parentElement = this
    this.children.push(child)
    const setConnected = (node, value) => { node.isConnected = value; for (const sub of node.children) setConnected(sub, value) }
    setConnected(child, true)
    return child
  }
  removeChild(child) {
    const i = this.children.indexOf(child)
    if (i >= 0) this.children.splice(i, 1)
    child.parentElement = null
    const setConnected = (node, value) => { node.isConnected = value; for (const sub of node.children) setConnected(sub, value) }
    setConnected(child, false)
    return child
  }
  setAttribute(k, v) { this.attributes.set(k, String(v)); if (k === 'class') this.className = String(v) }
  getAttribute(k) { return this.attributes.has(k) ? this.attributes.get(k) : null }
  removeAttribute(k) { this.attributes.delete(k); if (k === 'class') this.className = '' }
  hasAttribute(k) { return this.attributes.has(k) }
  getBoundingClientRect() { return this.rect }
  querySelector(sel) { return queryAll(this, sel, false)[0] || null }
  querySelectorAll(sel) { return queryAll(this, sel, false) }
  matches(sel) { return parseSelector(sel).some((steps) => matchesSteps(this, steps)) }
  closest(sel) {
    let node = this
    while (node !== null) {
      if (node.matches(sel)) return node
      node = node.parentElement
    }
    return null
  }
  contains(node) {
    let p = node
    while (p !== null) { if (p === this) return true; p = p.parentElement }
    return false
  }
  addEventListener() {}
  removeEventListener() {}
  remove() { if (this.parentElement !== null) this.parentElement.removeChild(this) }
}

const html = new FakeElement('html')
const head = new FakeElement('head')
const body = new FakeElement('body')
html.appendChild(head)
html.appendChild(body)
const documentListeners = new Map()
const document = {
  documentElement: html, head, body, hidden: false,
  querySelector(sel) { return queryAll(html, sel, true)[0] || null },
  querySelectorAll(sel) { return queryAll(html, sel, false) },
  getElementById(id) { return queryAll(html, '#' + id, true)[0] || allDescendants(html).find((node) => node.id === id) || null },
  createElement(tag) { return new FakeElement(tag) },
  addEventListener(type, fn) {
    let set = documentListeners.get(type)
    if (set === undefined) { set = new Set(); documentListeners.set(type, set) }
    set.add(fn)
  },
  removeEventListener(type, fn) {
    const set = documentListeners.get(type)
    if (set !== undefined) set.delete(fn)
  },
}
/** Deliver one document event to the listeners this harness captured. */
const fireDocument = (type) => {
  const set = documentListeners.get(type)
  if (set === undefined) return
  for (const fn of Array.from(set)) fn({ type })
}

const storage = new Map()
const localStorage = {
  getItem(k) { return storage.has(k) ? storage.get(k) : null },
  setItem(k, v) { storage.set(k, String(v)) },
  removeItem(k) { storage.delete(k) },
}

globalThis.window = globalThis
globalThis.document = document
globalThis.localStorage = localStorage
globalThis.innerHeight = 800
globalThis.getComputedStyle = (el) => el.computed || (el.computed = computedFor(el))
globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
globalThis.requestAnimationFrame = (fn) => setTimeout(() => fn(performance.now()), 0)
globalThis.cancelAnimationFrame = (id) => clearTimeout(id)
globalThis.requestIdleCallback = (fn) => setTimeout(() => fn({ timeRemaining: () => 5 }), 0)
globalThis.cancelIdleCallback = (id) => clearTimeout(id)
globalThis.Element = FakeElement
globalThis.HTMLElement = FakeElement
globalThis.Text = class {}
globalThis.Node = class {}
globalThis.CSSAnimation = class {}
globalThis.addEventListener = () => {}
globalThis.removeEventListener = () => {}
globalThis.__mos = []
globalThis.MutationObserver = class {
  constructor(callback) { this.callback = callback; globalThis.__mos.push(this) }
  observe() {}
  disconnect() {}
  takeRecords() { return [] }
}
/** Deliver one synthetic MutationRecord to every observer the bundle created. */
const fireMutation = (record) => {
  for (const observer of globalThis.__mos) {
    try { observer.callback([record], observer) } catch { /* one stale observer must not stop the delivery */ }
  }
}
globalThis.__ros = []
globalThis.ResizeObserver = class {
  constructor(cb) { this.cb = cb; this.targets = new Set(); globalThis.__ros.push(this) }
  observe(t) { this.targets.add(t) }
  unobserve(t) { this.targets.delete(t) }
  disconnect() { this.targets.clear() }
}

let factory = null
globalThis.window.__ModuleLoader__ = { load(spec) { factory = spec.factory } }

const fakeReact = {
  createElement: (type, props) => ({ type, props }),
  useState: (initial) => [initial, () => {}],
  useEffect() {},
  useLayoutEffect() {},
  useRef: (v) => ({ current: v }),
  memo: (fn) => fn,
}
class FakeSessionEventStream {
  async *follow(request) {
    this.lastRequest = request
    yield { type: 'opened', page: { records: [{ event: { type: 'request/header', header: { tools: new Array(50000).fill('x') } } }] } }
    yield { type: 'notification', notification: { frame: { revision: 1 } } }
    yield { type: 'entry', entry: { event: { type: 'tool/call', arguments: 'z'.repeat(20000) } } }
  }
  async readPage(request) {
    this.lastRequest = request
    return { records: [{ event: { type: 'tool/result', output: 'y'.repeat(60000) } }] }
  }
}
const fakeSessionController = { SessionEventStream: FakeSessionEventStream }
const requireStub = (name) => {
  if (name === 'react') return fakeReact
  if (name === '@deepseek-ai/dsh-api-session-controller') return fakeSessionController
  throw new Error('check-perf: unexpected require ' + name)
}
const marker = "    return {\n      inject: ['slots'],"
const expose = artifact.replace(marker, "    globalThis.__PERF__ = { createLongChatRender, createSessionListGate, sameSessionListVisible, createIdleScheduler, longChatFlowItems, longChatContentBoxHeight, longChatGuard, mountMarkdownTheme, markMarkdownTables, STYLES, MD_THEME, createLazyMedia, createBackgroundSleep, createCssDefuse, createLightGuardCss, createStreamTrim, streamTrimStats, streamTrimClampRequest, streamTrimSlimEvent, createClaudeFonts, CLAUDE_FONT_CSS, claudeOptionalFontRules, createAntigravityComposer, AG_COMPOSER_CSS, createHoverPreviewGuard, createFoldGlide };\n" + marker)
if (!expose.includes('__PERF__')) throw new Error('check-perf: the artifact shape changed')
new Function('window', 'document', 'localStorage', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback', 'ResizeObserver', 'MutationObserver', 'Element', 'HTMLElement', 'Text', 'Node', 'CSSAnimation', 'getComputedStyle', expose)(
  globalThis.window, document, localStorage, globalThis.matchMedia, globalThis.requestAnimationFrame, globalThis.cancelAnimationFrame, globalThis.requestIdleCallback, globalThis.cancelIdleCallback, globalThis.ResizeObserver, globalThis.MutationObserver, globalThis.Element, globalThis.HTMLElement, globalThis.Text, globalThis.Node, globalThis.CSSAnimation, globalThis.getComputedStyle,
)
factory(requireStub)
const perf = globalThis.__PERF__
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let failures = 0
const check = (label, ok, detail = '') => {
  console.log((ok ? 'ok   ' : 'FAIL ') + label + (detail === '' ? '' : ' :: ' + detail))
  if (!ok) failures += 1
}

function clearBody() {
  while (body.children.length > 0) body.removeChild(body.children[0])
}

function makeRow(i, height) {
  const row = new FakeElement('div')
  row.setAttribute('data-chat-flow-key', 'k' + i)
  row.setRect(height === undefined ? 100 : height, 0, 640)
  row.computed = Object.assign(computedFor(row), { paddingTop: '10px', paddingBottom: '10px', borderTopWidth: '1px', borderBottomWidth: '1px' })
  return row
}

function makeColumn(count, height) {
  const col = new FakeElement('div')
  col.setAttribute('data-chat-flow', '')
  col.setRect(600, 0, 640)
  for (let i = 0; i < count; i += 1) col.appendChild(makeRow(i, height))
  return col
}

// 1) pure geometry helpers and the rc.2 flow selectors
check('content-box height subtracts padding and border', perf.longChatContentBoxHeight(100, { paddingTop: '10px', paddingBottom: '10px', borderTopWidth: '1px', borderBottomWidth: '1px' }) === 78)
{
  const col = new FakeElement('div')
  const direct = new FakeElement('div'); direct.setAttribute('data-chat-flow-key', 'a')
  const slot = new FakeElement('div'); slot.setAttribute('data-slot', 'conversation.chat.flow')
  const inside = new FakeElement('div'); inside.setAttribute('data-chat-flow-key', 'b')
  col.appendChild(direct); slot.appendChild(inside); col.appendChild(slot)
  const items = perf.longChatFlowItems(col)
  check('flow rows are direct children or inside the flow slot anchor', items.length === 2 && items[0] === direct && items[1] === inside)
}

// 2) row-level content-visibility: real heights, guards, width reset, teardown
{
  clearBody()
  const col = makeColumn(30)
  body.appendChild(col)
  const stop = perf.createLongChatRender()
  await sleep(150)
  const rows = Array.from(col.children)
  check('a long list gets per-row content-visibility marks', rows.every((r) => r.hasAttribute('data-dsh-motion-row')))
  check('each row pins its measured content-box height', rows.every((r) => r.style.getPropertyValue('contain-intrinsic-block-size') === 'auto 78px'), rows[0].style.getPropertyValue('contain-intrinsic-block-size'))
  check('the literal height variable is kept for diagnostics', rows[0].style.getPropertyValue('--dsh-motion-row-h') === '78px')
  // Width change: marks come off immediately, then the delayed pass re-pins.
  const ro = globalThis.__ros[globalThis.__ros.length - 1]
  ro.cb([{ target: col, contentRect: { width: 900, height: 600 } }])
  check('the ResizeObserver callback itself writes nothing (no RO loop)', rows.every((r) => r.hasAttribute('data-dsh-motion-row')))
  await sleep(30)
  check('a width change clears the old pins on the next frame', rows.every((r) => !r.hasAttribute('data-dsh-motion-row')))
  await sleep(320)
  check('the delayed pass re-pins rows at the new width', rows.every((r) => r.hasAttribute('data-dsh-motion-row')))
  stop()
  check('teardown removes every row mark and inline pin', rows.every((r) => !r.hasAttribute('data-dsh-motion-row') && r.style.getPropertyValue('contain-intrinsic-block-size') === ''))
  const saved = JSON.parse(storage.get('dsh-chat-smooth:render-cache.v1') || '{}')
  check('row heights persist by stable key and width bucket', saved.rows && saved.rows['data-chat-flow-key:k0@w640'] === 78, JSON.stringify(saved.rows && saved.rows['data-chat-flow-key:k0@w640']))
}

{
  // More rows than one fast pass and one slice can take: the idle work must
  // reschedule itself until every row is pinned.
  clearBody()
  const big = makeColumn(500)
  body.appendChild(big)
  const stop = perf.createLongChatRender()
  await sleep(600)
  check('a 500-row list is fully pinned across rescheduled idle slices', Array.from(big.children).every((r) => r.hasAttribute('data-dsh-motion-row')))
  stop()
}

{
  // rc.2 paginates history, so a real transcript can hold a handful of rows;
  // with exact per-row heights there is no minimum count any more.
  clearBody()
  const short = makeColumn(5)
  body.appendChild(short)
  const stop = perf.createLongChatRender()
  await sleep(120)
  check('a short list is still pinned with its real heights', Array.from(short.children).every((r) => r.hasAttribute('data-dsh-motion-row')))
  stop()
}

{
  clearBody()
  const col = makeColumn(30)
  const widget = new FakeElement('canvas')
  col.children[0].appendChild(widget)
  body.appendChild(col)
  const stop = perf.createLongChatRender()
  await sleep(150)
  check('a row containing a canvas is left fully rendered', !col.children[0].hasAttribute('data-dsh-motion-row'))
  check('its neighbours are still marked', col.children[1].hasAttribute('data-dsh-motion-row') && col.children[29].hasAttribute('data-dsh-motion-row'), Array.from(col.children).map((x, i) => x.hasAttribute('data-dsh-motion-row') ? i : null).filter((x) => x !== null).join(','))
  stop()
}

// 3) reasoning blocks and PTC steps: chunk-level pins, streaming stays unpinned
function makeBlock(text, height) {
  const block = new FakeElement('div')
  block.setAttribute('data-block', text)
  block.setRect(height, 0, 640)
  return block
}
{
  clearBody()
  const col = makeColumn(30)
  const row = col.children[10]
  const think = new FakeElement('div'); think.setAttribute('data-variant', 'think'); think.setAttribute('data-state', 'ok')
  const bodyRoot = new FakeElement('div'); bodyRoot.setAttribute('data-markdown-variant', 'compact')
  bodyRoot.setRect(1400, 0, 640)
  for (let i = 0; i < 3; i += 1) bodyRoot.appendChild(makeBlock('b' + i, 200))
  think.appendChild(bodyRoot); row.appendChild(think)
  body.appendChild(col)
  const stop = perf.createLongChatRender()
  await sleep(180)
  check('a tall settled reasoning body pins its direct blocks', Array.from(bodyRoot.children).every((b) => b.hasAttribute('data-dsh-motion-chunk')))
  check('each reasoning block keeps its measured content-box height', bodyRoot.children[0].style.getPropertyValue('contain-intrinsic-block-size') === 'auto 200px')
  stop()
}

{
  clearBody()
  const col = makeColumn(30)
  const row = col.children[10]
  const think = new FakeElement('div'); think.setAttribute('data-variant', 'think'); think.setAttribute('data-state', 'running')
  const bodyRoot = new FakeElement('div'); bodyRoot.setAttribute('data-markdown-variant', 'compact')
  bodyRoot.setRect(1400, 0, 640)
  for (let i = 0; i < 3; i += 1) bodyRoot.appendChild(makeBlock('r' + i, 200))
  think.appendChild(bodyRoot); row.appendChild(think)
  body.appendChild(col)
  const stop = perf.createLongChatRender()
  await sleep(180)
  check('a streaming reasoning body is not pinned block by block', Array.from(bodyRoot.children).every((b) => !b.hasAttribute('data-dsh-motion-chunk')))
  check('the stylesheet gives streaming reasoning bodies layout containment', perf.STYLES.includes('[data-variant="think"][data-state="running"] [data-markdown-variant="compact"]') && perf.STYLES.includes('contain: layout'))
  stop()
}

{
  clearBody()
  const col = makeColumn(30)
  const row = col.children[12]
  const group = new FakeElement('div'); group.setAttribute('data-step-process-content', ''); group.setAttribute('data-chat-flow', '')
  group.setRect(1400, 0, 640)
  const steps = []
  for (let i = 0; i < 3; i += 1) {
    const step = new FakeElement('div'); step.setAttribute('data-chat-flow-key', 'step' + i); step.setRect(200, 0, 640)
    steps.push(step); group.appendChild(step)
  }
  const running = new FakeElement('span'); running.setAttribute('data-state', 'running'); steps[1].appendChild(running)
  row.appendChild(group); body.appendChild(col)
  const stop = perf.createLongChatRender()
  await sleep(180)
  check('PTC process groups are chunked by step, not by paragraph', steps[0].hasAttribute('data-dsh-motion-chunk') && steps[2].hasAttribute('data-dsh-motion-chunk'))
  check('a step that still contains a running subtree is not pinned', !steps[1].hasAttribute('data-dsh-motion-chunk'))
  stop()
}

{
  clearBody()
  const col = makeColumn(30)
  const row = col.children[5]
  const content = new FakeElement('div'); content.setAttribute('data-code-block-content', '')
  const pre = new FakeElement('pre'); pre.setRect(300, 0, 640)
  pre.computed = Object.assign(computedFor(pre), { paddingTop: '16px', paddingBottom: '16px' })
  content.appendChild(pre); row.appendChild(content)
  body.appendChild(col)
  const stop = perf.createLongChatRender()
  await sleep(180)
  check('a tall settled code block pre is pinned as a chunk', pre.hasAttribute('data-dsh-motion-chunk'))
  check('its code-block padding is subtracted from the placeholder', pre.style.getPropertyValue('contain-intrinsic-block-size') === 'auto 268px', pre.style.getPropertyValue('contain-intrinsic-block-size'))
  stop()
}

// 4) :has(thead) replacement and the composer containment rule
check('the table theme uses :has() only on the legacy path', perf.MD_THEME.split('\n').filter((line) => line.includes('table:has(')).every((line) => line.includes('data-dsh-motion-render-perf')))
check('the table theme uses the JS-maintained thead marker', perf.MD_THEME.includes('table[data-dsh-motion-has-thead]'))
{
  clearBody()
  const col = new FakeElement('div'); col.setAttribute('data-chat-flow', '')
  const table = new FakeElement('table'); const thead = new FakeElement('thead'); table.appendChild(thead)
  const bare = new FakeElement('table')
  col.appendChild(table); col.appendChild(bare); body.appendChild(col)
  perf.markMarkdownTables()
  check('a table with thead gets the marker', table.hasAttribute('data-dsh-motion-has-thead'))
  check('a table without thead does not', !bare.hasAttribute('data-dsh-motion-has-thead'))
}
check('the composer uses contain: style only', perf.STYLES.includes('[data-composer-card]') && perf.STYLES.includes('contain: style'))
check('the stylesheet has no :has() left', !perf.STYLES.includes(':has('))
check('the render experiment gates the CV rules on a body mark', perf.STYLES.includes('body[data-dsh-motion-smooth][' + 'data-dsh-motion-render-perf' + '] [data-dsh-motion-row]') && perf.STYLES.includes('body[data-dsh-motion-smooth][' + 'data-dsh-motion-render-perf' + '] [data-dsh-motion-chunk]'))
check('the two performance experiments gate their respective helpers', artifact.includes('readPrefs().testRenderPerf && readPrefs().longChatRender') && artifact.includes('readPrefs().testPerfBoost && readPrefs().sessionListGate'))
check('a DSH settings section is registered for this plugin', artifact.includes("id: 'dsh-chat-smooth'") && artifact.includes("label: () => label"))

// 6) rc.2 session-list gate: projection-only updates coalesce, visible ones go at once
function row(id, title, tokens) {
  return { id, displayTitle: title, title, running: true, blank: false, updatedAt: 1, retainedBy: { direct: 0 }, projectionValues: { tokens } }
}
function state(tokens, title = 'A') {
  return { ids: ['a', 'b'], phase: 'ready', byId: { a: row('a', title, tokens), b: row('b', 'B', 1) }, projectionsBySession: { a: { state: 'ready', values: { tokens } } } }
}
const first = state(1)
check('projection-only change is not visible', perf.sameSessionListVisible(first, state(2)) === true)
check('a title change is visible', perf.sameSessionListVisible(first, state(1, 'A2')) === false)
const reordered = state(1); reordered.ids = ['b', 'a']
check('an order change is visible', perf.sameSessionListVisible(first, reordered) === false)

let current = first
let notifications = 0
const rawSet = function (next) { current = next; notifications += 1 }
const rawGet = function () { return current }
const store = { set: rawSet, getSnapshot: rawGet, subscribe(fn) { return () => {} } }
const ctx = { get(name) { return name === 'sessions' ? { list: store } : undefined } }
const stopGate = perf.createSessionListGate(ctx)
const projected = state(2)
store.set(projected)
check('projection-only set is held (no subscriber yet)', notifications === 0)
check('getSnapshot sees the pending state', store.getSnapshot() === projected)
await sleep(1100)
check('the held state flushes after one second', notifications === 1 && current === projected)
const visible = state(2, 'A2')
store.set(visible)
check('a visible change publishes immediately', notifications === 2 && current === visible)
const pending2 = state(3)
store.set(pending2)
stopGate()
check('teardown flushes the pending state', notifications === 3 && current === pending2)
check('teardown restores the store methods', store.set === rawSet && store.getSnapshot === rawGet)


// 7) chat media on demand (qingzhou M6 + perf-doctor lazyMedia, one switch)
{
  clearBody()
  document.hidden = false
  const flow = new FakeElement('div'); flow.setAttribute('data-chat-flow', '')
  const img = new FakeElement('img')
  const eager = new FakeElement('img'); eager.setAttribute('loading', 'eager'); eager.setAttribute('decoding', 'sync')
  const video = new FakeElement('video'); video.paused = true; video.pauseCalls = 0; video.pause = function () { this.pauseCalls += 1; this.paused = true }
  const outside = new FakeElement('img')
  flow.appendChild(img); flow.appendChild(eager); flow.appendChild(video)
  body.appendChild(flow); body.appendChild(outside)
  const stopMedia = perf.createLazyMedia()
  check('a chat image gains loading=lazy', img.getAttribute('loading') === 'lazy', String(img.getAttribute('loading')))
  check('a chat image gains decoding=async', img.getAttribute('decoding') === 'async', String(img.getAttribute('decoding')))
  check('a chat video prefetches metadata only', video.getAttribute('preload') === 'metadata', String(video.getAttribute('preload')))
  check('host-set eager/sync attributes are left alone', eager.getAttribute('loading') === 'eager' && eager.getAttribute('decoding') === 'sync' && !eager.hasAttribute('data-dsh-motion-lazy-media'))
  check('images outside the chat flow are not touched', outside.getAttribute('loading') === null)
  video.paused = false
  document.hidden = true
  fireDocument('visibilitychange')
  check('hiding the page pauses the chat video', video.paused === true && video.pauseCalls === 1, 'paused=' + video.paused + ' calls=' + video.pauseCalls)
  document.hidden = false
  fireDocument('visibilitychange')
  stopMedia()
  check('media teardown restores every written attribute exactly', img.getAttribute('loading') === null && img.getAttribute('decoding') === null && video.getAttribute('preload') === null && img.getAttribute('data-dsh-motion-lazy-media') === null)
  check('media teardown keeps the host-set attributes', eager.getAttribute('loading') === 'eager' && eager.getAttribute('decoding') === 'sync')
  check('media teardown removes the visibility listener', (documentListeners.get('visibilitychange') ?? new Set()).size === 0, String((documentListeners.get('visibilitychange') ?? new Set()).size))
  outside.remove()
}

// 8) background parking and deep sleep (qingzhou deep sleep + perf-doctor pauseHidden)
{
  clearBody()
  document.hidden = false
  const getHtmlAttr = (name) => document.documentElement.getAttribute(name)
  let slept = 0
  let woke = 0
  const stopSleep = perf.createBackgroundSleep(() => { slept += 1 }, () => { woke += 1 }, 20)
  check('nothing is parked while the page is visible', getHtmlAttr('data-dsh-motion-parked') === null)
  document.hidden = true
  fireDocument('visibilitychange')
  check('hiding the page parks animations on the document root', getHtmlAttr('data-dsh-motion-parked') !== null)
  check('deep sleep waits before parking helpers', slept === 0)
  await sleep(70)
  check('a hidden page eventually reaches deep sleep', slept === 1 && getHtmlAttr('data-dsh-motion-sleep') !== null, 'slept=' + slept)
  document.hidden = false
  fireDocument('visibilitychange')
  check('showing the page wakes the parked helpers', woke === 1 && getHtmlAttr('data-dsh-motion-sleep') === null && getHtmlAttr('data-dsh-motion-parked') === null)
  document.hidden = true
  fireDocument('visibilitychange')
  await sleep(70)
  stopSleep()
  check('switching the experiment off while parked wakes what it parked', woke === 2 && getHtmlAttr('data-dsh-motion-sleep') === null && getHtmlAttr('data-dsh-motion-parked') === null, 'woke=' + woke)
  document.hidden = false
  fireDocument('visibilitychange')
  check('after teardown visibility changes are ignored', slept === 2 && woke === 2, 'slept=' + slept + ' woke=' + woke)
  check('the stylesheet pauses animations and transitions while parked', perf.STYLES.includes('html[data-dsh-motion-parked] body[data-dsh-motion-smooth] *') && perf.STYLES.includes('animation-play-state: paused'))
}
check('lazy media and background sleep are gated by their own experiment switches', artifact.includes('lazyMedia: () => readPrefs().testLazyMedia') && artifact.includes('backgroundSleep: () => readPrefs().testBackgroundSleep'))

// 9) rc.3 host motion: only rows the host actually animates give way, not the whole turn's scope
{
  clearBody()
  const col = makeColumn(30)
  // rc.3 puts an empty data-chat-motion on the column for the whole running turn when
  // "collapse on next message" is selected: it is only a scope for margin transitions.
  col.setAttribute('data-chat-motion', '')
  body.appendChild(col)
  const stop = perf.createLongChatRender()
  await sleep(200)
  check('rc.3 the column-level motion scope alone keeps rows pinned', Array.from(col.children).every((r) => r.hasAttribute('data-dsh-motion-row')))

  // A row the host is collapsing carries the non-empty value itself.
  const collapsing = col.children[5]
  collapsing.setAttribute('data-chat-motion', 'collapse')
  check('longChatGuard reports host motion for a collapsing row', perf.longChatGuard(collapsing) === 'motion')
  fireMutation({ type: 'attributes', target: collapsing, attributeName: 'data-chat-motion', oldValue: null, addedNodes: [], removedNodes: [] })
  await sleep(300)
  check('a row the host starts collapsing is unpinned', !collapsing.hasAttribute('data-dsh-motion-row'))
  check('its untouched neighbours stay pinned', col.children[6].hasAttribute('data-dsh-motion-row'))
  collapsing.removeAttribute('data-chat-motion')
  fireMutation({ type: 'attributes', target: collapsing, attributeName: 'data-chat-motion', oldValue: 'collapse', addedNodes: [], removedNodes: [] })
  await sleep(300)
  check('the row is pinned again after the host releases it', collapsing.hasAttribute('data-dsh-motion-row'))

  // A box inside a row can be the host's animation subject too.
  const host = col.children[7]
  const inner = new FakeElement('div')
  inner.setAttribute('data-chat-motion', 'reveal')
  host.appendChild(inner)
  check('a row with a host-motion descendant is guarded', perf.longChatGuard(host) === 'motion')
  fireMutation({ type: 'attributes', target: inner, attributeName: 'data-chat-motion', oldValue: null, addedNodes: [], removedNodes: [] })
  await sleep(300)
  check('a row with a host-motion descendant is unpinned', !host.hasAttribute('data-dsh-motion-row'))
  host.removeChild(inner)
  fireMutation({ type: 'attributes', target: host, attributeName: 'data-chat-motion', oldValue: 'reveal', addedNodes: [], removedNodes: [] })
  await sleep(300)
  check('the row is pinned again when the descendant stops moving', host.hasAttribute('data-dsh-motion-row'))
  stop()
}

// ---------------------------------------------------------------------------
// Ported performance helpers: CSS invalidation fix, light-guard CSS, stream trim
// ---------------------------------------------------------------------------
{
  const fontRule = { selectorText: '.g > :nth-child(2) > :last-child' }
  const generalRule = { selectorText: '.card > [data-slot-item]:where(:not(:has(~ [data-slot-error], ~ [data-slot-item] > *))) > :last-child' }
  const remoteRule = { selectorText: '.dshRemoteServiceAddress:has(form) > span' }
  const sheet = (path, rules) => ({ ownerNode: { getAttribute: (name) => name === 'data-path' ? path : null }, cssRules: rules })
  const oldSheets = document.styleSheets
  document.styleSheets = [
    sheet('src/client/FontSettingsGroup.module.css', [fontRule]),
    sheet('src/client/GeneralSection.module.css', [generalRule]),
    sheet('plugins/dsh-harness-remote/client.css', [remoteRule]),
  ]
  const stop = perf.createCssDefuse()
  check('css defuse rewrites FontSettingsGroup nth-child selector', fontRule.selectorText === '.g > :last-child > :last-child', fontRule.selectorText)
  check('css defuse disables GeneralSection :has rule', generalRule.selectorText === ':not(*)', generalRule.selectorText)
  check('css defuse disables remote :has(form) rule', remoteRule.selectorText === ':not(*)', remoteRule.selectorText)
  stop()
  check('css defuse restores every rewritten selector', fontRule.selectorText === '.g > :nth-child(2) > :last-child' && generalRule.selectorText.includes(':has(') && remoteRule.selectorText.includes(':has(form)'))
  document.styleSheets = oldSheets

  const stopCss = perf.createLightGuardCss()
  const style = document.getElementById('dsh-chat-smooth-light-guard-css')
  check('light-guard CSS mounts the turn and step rules', style !== null && style.textContent.includes('[data-chat-turn]:not([hidden])') && style.textContent.includes('[data-step-process]:not([hidden])'))
  check('light-guard CSS skips rc.3 rows hidden by an ancestor', style.textContent.includes('[data-chat-turn]:not([hidden]):not([hidden] *)') && style.textContent.includes('[data-step-process]:not([hidden]):not([hidden] *)'))
  check('light-guard CSS excludes rows already owned by long-chat', style.textContent.includes(':not([data-dsh-motion-row] [data-chat-turn])') && style.textContent.includes(':not([data-dsh-motion-row] [data-step-process])'))
  stopCss()
  check('light-guard CSS is removed on teardown', document.getElementById('dsh-chat-smooth-light-guard-css') === null)

  const Stream = FakeSessionEventStream
  const originalFollow = Stream.prototype.follow
  const originalReadPage = Stream.prototype.readPage
  const stopStream = perf.createStreamTrim()
  check('stream trim installs on SessionEventStream', perf.streamTrimStats().status === 'installed')
  const stream = new Stream()
  const frames = stream.follow({ maxMessages: 500, turnWindow: { minMessages: 5, minTurns: 3 } })
  const first = await frames.next()
  check('stream trim clamps maxMessages to 100', stream.lastRequest.maxMessages === 100, JSON.stringify(stream.lastRequest))
  check('stream trim clamps turnWindow to 20 messages and 1 turn', stream.lastRequest.turnWindow.minMessages === 20 && stream.lastRequest.turnWindow.minTurns === 1, JSON.stringify(stream.lastRequest.turnWindow))
  const header = first.value.page.records[0].event.header
  check('stream trim drops oversized tool schema', Array.isArray(header.tools) && header.tools.length === 0 && header.toolsDropped === 50000, JSON.stringify(header.toolsDropped))
  const notification = await frames.next()
  check('stream trim passes rc.3 assistant-stream notification frames through unchanged', notification.value.type === 'notification' && notification.value.notification.frame.revision === 1, JSON.stringify(notification.value))
  const entry = await frames.next()
  check('stream trim elides oversized tool-call arguments on an rc.3 entry frame', entry.value.type === 'entry' && entry.value.entry.event.arguments.includes('已折叠'), entry.value.entry.event.arguments.slice(0, 80))
  const page = await stream.readPage({ maxMessages: 500 })
  check('stream trim elides oversized tool output on readPage', page.records[0].event.output.includes('已折叠'), page.records[0].event.output.slice(0, 80))
  const stats = perf.streamTrimStats()
  check('stream trim records opens, results, arguments and trimmed chars', stats.opens === 1 && stats.resultsTrimmed === 1 && stats.argsTrimmed === 1 && stats.trimmedChars > 0, JSON.stringify(stats))
  stopStream()
  check('stream trim restores prototype methods on teardown', Stream.prototype.follow === originalFollow && Stream.prototype.readPage === originalReadPage)
}

// ---------------------------------------------------------------------------
// Global Claude typeface: shipped OFL faces, stacks and optional drop-point rules
// ---------------------------------------------------------------------------
{
  check('Claude font CSS declares the Latin and Cyrillic look-alikes',
    ['InterVariable.woff2','InterCyrillicVariable.woff2','NotoSerifVariable.woff2','NotoSerifCyrillicVariable.woff2','JetBrainsMonoVariable.woff2','JetBrainsMonoItalicVariable.woff2'].every((file) => perf.CLAUDE_FONT_CSS.includes(file)))
  check('Claude font CSS carries the UI, prose and code stacks',
    perf.CLAUDE_FONT_CSS.includes('--dsw-font-family:') && perf.CLAUDE_FONT_CSS.includes('Claude Style Inter') && perf.CLAUDE_FONT_CSS.includes('--dsh-claude-font-prose:') && perf.CLAUDE_FONT_CSS.includes('Claude Style Noto Serif') && perf.CLAUDE_FONT_CSS.includes('--ds-font-family-code:') && perf.CLAUDE_FONT_CSS.includes('Anthropic Mono Web'))
  check('Claude font CSS applies the prose stack to host markdown roots',
    perf.CLAUDE_FONT_CSS.includes('[class$="_markdown"]') && perf.CLAUDE_FONT_CSS.includes('var(--dsh-claude-font-prose)'))
  const optionalRules = perf.claudeOptionalFontRules(['AnthropicSansWebText.ttf'])
  check('optional Anthropic faces are declared only when the host reports them',
    optionalRules.includes("font-family: 'Anthropic Sans Web Text'") && optionalRules.includes('AnthropicSansWebText.ttf') && !optionalRules.includes('Anthropic Serif Web Text'))
  check('no optional face produces no font-face rule', perf.claudeOptionalFontRules([]) === '')
  const realFetch = globalThis.fetch
  globalThis.fetch = undefined
  const stopFont = perf.createClaudeFonts()
  const style = document.getElementById('dsh-chat-smooth-claude-fonts')
  check('Claude font helper mounts the base stylesheet and body mark', style !== null && style.textContent.includes('Claude Style Inter') && document.body.hasAttribute('data-dsh-motion-claude-font'))
  stopFont()
  check('Claude font helper removes its stylesheet and body mark on teardown', document.getElementById('dsh-chat-smooth-claude-fonts') === null && !document.body.hasAttribute('data-dsh-motion-claude-font'))
  globalThis.fetch = realFetch
}

// ---------------------------------------------------------------------------
// Antigravity composer skin: embedded geometry, DSH theme tokens and scoping
// ---------------------------------------------------------------------------
{
  const css = perf.AG_COMPOSER_CSS
  check('Antigravity composer CSS maps surfaces, borders and shadows to DSH tokens',
    css.includes('var(--dsw-specific-input-major)') && css.includes('var(--dsw-alias-border-l2') && css.includes('var(--dsw-alias-border-l3')
      && css.includes('var(--dsw-alias-bg-layer-1') && css.includes('var(--dsw-elevation-soft') && css.includes('var(--dsw-focus-ring-color'),
    'surface/border/shadow tokens')
  check('Antigravity composer CSS maps buttons and focus states to DSH semantic tokens',
    css.includes('var(--dsw-alias-button-contrast-fill') && css.includes('var(--dsw-alias-label-primary-inverted')
      && css.includes('var(--dsw-alias-button-floating-fill') && css.includes('var(--dsw-alias-state-error-primary')
      && css.includes('var(--dsw-alias-interactive-bg-hover-solid'),
    'button/error/interaction tokens')
  check('Antigravity composer CSS does not carry the source theme palette selectors',
    !css.includes('data-ag-theme') && !/#[0-9a-fA-F]{3,8}\b/.test(css) && !/rgba?\(/.test(css) && !css.includes('background: #'),
    'fixed palette check')
  check('Antigravity composer CSS targets the host composer geometry',
    css.includes('[data-composer-card]') && css.includes("[class*='_composerHero']")
      && css.includes("data-slot='conversation.input.attachments'") && css.includes("data-slot='conversation.input.permission'")
      && css.includes("button[class*='_primary']"),
    'host hooks')
  check('Antigravity composer CSS leaves model-menu width to the host',
    !css.includes('min-width: min(300px') && !css.includes('max-width: min(420px') && !css.includes('width: min(300px') && !css.includes('width: fit-content'),
    'the 240px host settings menu must stay inside the conversation column')
  const anchorRuleStart = css.lastIndexOf('body[data-dsh-motion-smooth][data-dsh-motion-ag-composer]', css.indexOf('left: max(12px, anchor(left));'))
  const anchorSelector = anchorRuleStart < 0 ? '' : css.slice(anchorRuleStart, css.indexOf('{', anchorRuleStart))
  check('Antigravity composer CSS anchors root, model and effort panes to one trigger edge',
    anchorRuleStart >= 0 && anchorSelector.includes('[data-model-menu]') && !anchorSelector.includes('_settingsMenu')
      && css.includes('justify-self: safe start;'),
    'same left edge and bottom anchor for every pane')
  check('Antigravity composer CSS stays scoped to the plugin body marks',
    css.includes('body[data-dsh-motion-smooth][data-dsh-motion-ag-composer]')
      && css.includes(":not([data-conversation-variant='embedded'] *)"),
    'scope check')
  const stopComposer = perf.createAntigravityComposer()
  const style = document.getElementById('dsh-chat-smooth-ag-composer')
  check('Antigravity composer helper mounts its stylesheet and body mark',
    style !== null && style.textContent.includes('--ag-send-arrow-mask') && document.body.hasAttribute('data-dsh-motion-ag-composer'))
  stopComposer()
  check('Antigravity composer helper removes its stylesheet and body mark on teardown',
    document.getElementById('dsh-chat-smooth-ag-composer') === null && !document.body.hasAttribute('data-dsh-motion-ag-composer'))
}

// ---------------------------------------------------------------------------
// Ripple glyph background: vendored field, theme tokens and frosted veil
// ---------------------------------------------------------------------------
{
  const vendorBundle = await readFile(resolve(here, '..', 'vendor', 'bundle.js'), 'utf8')
  check('Ripple stylesheet maps ink, wave and code face onto host theme tokens',
    vendorBundle.includes('--dsh-motion-ripple-ink: var(--dsw-alias-label-secondary)')
      && vendorBundle.includes('--dsh-motion-ripple-wave: var(--dsw-alias-link')
      && vendorBundle.includes('--dsh-motion-ripple-font: var(--dsh-claude-font-code'),
    'theme token mapping')
  check('Ripple stylesheet keeps the frosted veil between glyphs and content',
    vendorBundle.includes('backdrop-filter: blur(3px)') && vendorBundle.includes('-webkit-backdrop-filter: blur(3px)')
      && vendorBundle.includes('color-mix(in srgb, var(--dsw-alias-bg-base) 20%, transparent)')
      && vendorBundle.includes('z-index: -2') && vendorBundle.includes('z-index: -1')
      && vendorBundle.includes('pointer-events: none'),
    'blur layer layering')
  check('Ripple surface is scoped to the plugin body mark and the vendor exports its installer',
    vendorBundle.includes('body[data-dsh-motion-smooth] [data-dsh-motion-ripple]')
      && vendorBundle.includes('installRipple'),
    'scope and export')
}

// ---------------------------------------------------------------------------
// Fold glide: host column scope vs row-level motion, easing, reverse during opening
// ---------------------------------------------------------------------------
{
  clearBody()
  const scroller = new FakeElement('div')
  scroller.setAttribute('data-conversation-scroll', '')
  body.appendChild(scroller)
  const flow = new FakeElement('div')
  flow.setAttribute('data-chat-flow', '')
  flow.setAttribute('data-chat-motion', '')
  scroller.appendChild(flow)
  let animations = []
  const animateOn = (element) => {
    element.animate = (keyframes, options) => {
      const animation = {
        target: element, keyframes, options, currentTime: 0, playState: 'running', onfinish: null,
        cancel() { if (this.playState !== 'cancelled') this.playState = 'cancelled' },
      }
      animations.push(animation)
      return animation
    }
  }
  const finishAnimation = (animation) => {
    if (animation.playState !== 'running') return
    animation.currentTime = animation.options.duration
    animation.playState = 'finished'
    if (animation.onfinish !== null) animation.onfinish()
  }
  const root = new FakeElement('div')
  root.setRect(25, 0, 640)
  const header = new FakeElement('div')
  header.setAttribute('data-disclosure-header', '')
  const control = new FakeElement('div')
  control.setAttribute('data-disclosure-row', '')
  control.setAttribute('data-expandable', 'true')
  control.setAttribute('aria-expanded', 'false')
  header.appendChild(control)
  root.appendChild(header)
  flow.appendChild(root)
  let open = false
  let bodyEl = null
  const bodyHeight = 300
  const toggle = () => {
    open = !open
    control.setAttribute('aria-expanded', String(open))
    if (open) {
      bodyEl = new FakeElement('div')
      bodyEl.getBoundingClientRect = () => {
        let height = bodyHeight
        const running = animations.filter((a) => a.target === bodyEl && a.playState === 'running').pop()
        if (running !== undefined) {
          const from = parseFloat(running.keyframes[0].height)
          const to = parseFloat(running.keyframes[running.keyframes.length - 1].height)
          const progress = Math.min(1, Math.max(0, running.currentTime / running.options.duration))
          height = from + (to - from) * progress
        }
        return { left: 0, top: 0, width: 640, height, right: 640, bottom: height }
      }
      animateOn(bodyEl)
      root.appendChild(bodyEl)
      fireMutation({ type: 'childList', target: root, addedNodes: [bodyEl], removedNodes: [] })
    } else if (bodyEl !== null) {
      const gone = bodyEl
      root.removeChild(gone)
      bodyEl = null
      fireMutation({ type: 'childList', target: root, addedNodes: [], removedNodes: [gone] })
    }
  }
  control.click = toggle
  const clickControl = (target) => {
    const event = { target, defaultPrevented: false, stopped: false, preventDefault() { this.defaultPrevented = true }, stopPropagation() { this.stopped = true } }
    for (const listener of Array.from(documentListeners.get('click') ?? [])) listener(event)
    if (!event.defaultPrevented) target.click()
    return event
  }
  const stopFold = perf.createFoldGlide({})
  clickControl(control)
  check('fold glide runs for a disclosure inside the host column scope with travel-scaled ease-out', animations.length === 1 && animations[0].options.easing === 'ease-out', JSON.stringify(animations.map((a) => a.options.easing)))
  check('a rolling disclosure suspends native scroll anchoring on the transcript scroller', scroller.hasAttribute('data-dsh-motion-fold-rolling') && perf.STYLES.includes('[data-dsh-motion-fold-rolling]') && perf.STYLES.includes('overflow-anchor: none'), 'hold=' + scroller.hasAttribute('data-dsh-motion-fold-rolling'))
  check('opening animates from the collapsed height to the mounted body', animations[0].keyframes[0].height === '0px' && animations[0].keyframes[animations[0].keyframes.length - 1].height === '300px', JSON.stringify(animations[0]?.keyframes))
  finishAnimation(animations[0])
  check('finished opening restores the clip and leaves no rolling mark', bodyEl !== null && !bodyEl.hasAttribute('data-dsh-motion-rolling') && bodyEl.style.overflow !== 'hidden')
  check('the opening roll releases scroll anchoring when it finishes', !scroller.hasAttribute('data-dsh-motion-fold-rolling'))
  clickControl(control)
  check('closing roll uses travel-scaled ease-out and holds its floor', animations.length === 2 && animations[1].options.easing === 'ease-out' && animations[1].options.fill === 'forwards', JSON.stringify(animations[1]?.options))
  check('the closing roll suspends scroll anchoring until the body is handed back', scroller.hasAttribute('data-dsh-motion-fold-rolling'), 'hold=' + scroller.hasAttribute('data-dsh-motion-fold-rolling'))
  finishAnimation(animations[1])
  check('closing replays the host press and cancels the held animation after removal', open === false && bodyEl === null && animations[1].playState === 'cancelled', 'open=' + open + ' state=' + (animations[1]?.playState))
  check('the closed fold releases the transcript scroll hold', !scroller.hasAttribute('data-dsh-motion-fold-rolling'))
  root.setAttribute('data-chat-motion', 'collapse')
  const beforeHost = animations.length
  clickControl(control)
  check('a row the host is collapsing is left to the host', animations.length === beforeHost && open === true, 'anims=' + animations.length)
  clickControl(control)
  root.removeAttribute('data-chat-motion')
  control.setAttribute('aria-haspopup', 'menu')
  const beforePopup = animations.length
  clickControl(control)
  check('a popup control opens no fold glide', animations.length === beforePopup && open === true, 'anims=' + animations.length)
  clickControl(control)
  control.removeAttribute('aria-haspopup')
  animations = []
  clickControl(control)
  const opening = animations[0]
  opening.currentTime = 40
  clickControl(control)
  check('a press during opening starts a second roll without cancelling the opening', opening.playState === 'running' && animations.length === 2 && animations[1].playState === 'running', 'states=' + animations.map((a) => a.playState).join(','))
  check('the reverse roll starts from the painted height, not the full body', animations[1].keyframes[0].height === '100px', JSON.stringify(animations[1].keyframes))
  finishAnimation(animations[1])
  check('the reversed fold removes the body and clears its rolling clip', open === false && bodyEl === null && !animations[1].target.hasAttribute('data-dsh-motion-rolling'))

  const group = new FakeElement('div')
  group.setAttribute('data-step-process', '')
  const groupHeader = new FakeElement('div')
  const groupControl = new FakeElement('div')
  groupControl.setAttribute('data-disclosure-row', '')
  groupControl.setAttribute('data-expandable', 'true')
  groupControl.setAttribute('aria-expanded', 'false')
  groupControl.setAttribute('aria-controls', 'fold-group-body')
  const groupBody = new FakeElement('div')
  groupBody.id = 'fold-group-body'
  groupBody.setAttribute('data-step-process-body', '')
  groupBody.setAttribute('hidden', '')
  groupHeader.appendChild(groupControl)
  group.appendChild(groupHeader)
  group.appendChild(groupBody)
  flow.appendChild(group)
  let groupOpen = false
  groupControl.click = () => {
    groupOpen = !groupOpen
    groupControl.setAttribute('aria-expanded', String(groupOpen))
    if (groupOpen) groupBody.removeAttribute('hidden')
    else groupBody.setAttribute('hidden', '')
  }
  const beforeGroup = animations.length
  clickControl(groupControl)
  check('a process group inside the host column scope is left to the host batch', animations.length === beforeGroup && groupOpen === true && !groupBody.hasAttribute('hidden'), 'anims=' + animations.length)
  stopFold()
}

// ---------------------------------------------------------------------------
// Sidebar hover preview guard: only sidebar rows, only mouse/pen, removable
// ---------------------------------------------------------------------------
{
  clearBody()
  const sidebar = new FakeElement('div')
  sidebar.setAttribute('data-slot', 'sidebar')
  const row = new FakeElement('div')
  row.setAttribute('data-row-key', 'session:s1')
  const child = new FakeElement('span')
  row.appendChild(child)
  sidebar.appendChild(row)
  const input = new FakeElement('input')
  row.appendChild(input)
  body.appendChild(sidebar)
  const outside = new FakeElement('div')
  outside.setAttribute('data-row-key', 'session:s2')
  body.appendChild(outside)
  let reached = 0
  const sentinel = () => { reached += 1 }
  const stopGuard = perf.createHoverPreviewGuard()
  document.addEventListener('pointerover', sentinel)
  const fireOver = (target, pointerType = 'mouse') => {
    let stopped = false
    let immediate = false
    const event = { target, pointerType, stopPropagation() { stopped = true }, stopImmediatePropagation() { immediate = true } }
    for (const listener of Array.from(documentListeners.get('pointerover') ?? [])) {
      listener(event)
      if (immediate) break
    }
    return { stopped, immediate }
  }
  const blocked = fireOver(child)
  check('hover guard stops pointerover on a sidebar row child', blocked.stopped && blocked.immediate && reached === 0 && globalThis.__DSH_CHAT_SMOOTH_HOVER_GUARD__.blocked() === 1, JSON.stringify({ blocked, reached }))
  const outsideEvent = fireOver(outside)
  check('hover guard leaves rows outside the sidebar alone', !outsideEvent.stopped && reached === 1, JSON.stringify({ outsideEvent, reached }))
  const touchEvent = fireOver(child, 'touch')
  check('hover guard ignores touch pointerover', !touchEvent.stopped && reached === 2, JSON.stringify({ touchEvent, reached }))
  const inputEvent = fireOver(input)
  check('hover guard leaves editable fields inside a row alone', !inputEvent.stopped && reached === 3, JSON.stringify({ inputEvent, reached }))
  stopGuard()
  const afterStop = fireOver(child)
  check('hover guard removes its listener and handle on teardown', !afterStop.stopped && reached === 4 && globalThis.__DSH_CHAT_SMOOTH_HOVER_GUARD__ === undefined, JSON.stringify({ afterStop, reached }))
  document.removeEventListener('pointerover', sentinel)
}

console.log(failures === 0 ? 'performance helper checks passed' : failures + ' check(s) failed')
process.exit(failures === 0 ? 0 : 1)
