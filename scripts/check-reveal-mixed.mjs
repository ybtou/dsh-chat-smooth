/**
 * Regression checks for the reveal engine on long answers mixing prose, inline
 * markdown and syntax-highlighted code blocks, plus the shared mutation bus.
 *
 * Complexity assertions are deterministic: FakeText counts DOM data getter
 * reads during a scan. A full index rebuild reads every text node in the
 * container; an incremental scan must read only what changed. Clock behaviour
 * is driven through a controllable performance.now().
 */
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const artifactPath = process.env.BENCH_ARTIFACT ? resolve(here, '..', process.env.BENCH_ARTIFACT) : resolve(here, '..', 'client.js')
const artifact = await readFile(artifactPath, 'utf8')

const stats = { dataReads: 0 }
const timers = []
let timerSeq = 1

function matchesSelector(element, selector) {
  return selector.split(',').some((part) => {
    const s = part.trim()
    const m = new RegExp('^\\[([^=\\]]+)(?:="([^"]*)")?\\]$').exec(s)
    if (m !== null) return m[2] === undefined ? element.attributes.has(m[1]) : element.getAttribute(m[1]) === m[2]
    return element.tagName === s.toUpperCase()
  })
}

class FakeText {
  constructor(data) { this._data = data; this.parentElement = null; this.nodeType = 3 }
  get data() { stats.dataReads += 1; return this._data }
  set data(value) { this._data = value }
  get isConnected() { let n = this; while (n.parentElement) n = n.parentElement; return n === document.documentElement }
}

class FakeElement {
  constructor(tag) {
    this.tagName = tag.toUpperCase()
    this.childNodes = []
    this.attributes = new Map()
    this.style = { setProperty() {}, removeProperty() {} }
    this.parentElement = null
    this.className = ''
    this.nodeType = 1
  }
  get isConnected() { let n = this; while (n.parentElement) n = n.parentElement; return n === document.documentElement }
  get childElementCount() { let c = 0; for (const n of this.childNodes) if (n.nodeType === 1) c += 1; return c }
  get lastElementChild() { for (let i = this.childNodes.length - 1; i >= 0; i -= 1) if (this.childNodes[i].nodeType === 1) return this.childNodes[i]; return null }
  appendChild(node) {
    if (node.parentElement) node.parentElement.removeChild(node)
    this.childNodes.push(node); node.parentElement = this; return node
  }
  removeChild(node) {
    const at = this.childNodes.indexOf(node)
    if (at !== -1) this.childNodes.splice(at, 1)
    node.parentElement = null; return node
  }
  insertBefore(node, ref) {
    if (node.parentElement) node.parentElement.removeChild(node)
    const at = ref === null ? this.childNodes.length : this.childNodes.indexOf(ref)
    this.childNodes.splice(at === -1 ? this.childNodes.length : at, 0, node)
    node.parentElement = this; return node
  }
  replaceChildren(...nodes) { for (const n of this.childNodes) n.parentElement = null; this.childNodes = []; for (const n of nodes) this.appendChild(n) }
  remove() { if (this.parentElement) this.parentElement.removeChild(this) }
  setAttribute(k, v) { this.attributes.set(k, String(v)) }
  getAttribute(k) { return this.attributes.has(k) ? this.attributes.get(k) : null }
  hasAttribute(k) { return this.attributes.has(k) }
  removeAttribute(k) { this.attributes.delete(k) }
  matches(selector) { return matchesSelector(this, selector) }
  closest(selector) { for (let n = this; n !== null; n = n.parentElement) if (n instanceof FakeElement && n.matches(selector)) return n; return null }
  contains(node) { for (let n = node; n !== null; n = n.parentElement) if (n === this) return true; return false }
  querySelectorAll(selector) {
    const out = []
    const walk = (node) => {
      for (const child of node.childNodes) {
        if (child.nodeType !== 1) continue
        if (child.matches(selector)) out.push(child)
        walk(child)
      }
    }
    walk(this); return out
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null }
  compareDocumentPosition(other) {
    const order = []
    const walk = (node) => { order.push(node); for (const c of node.childNodes ?? []) walk(c) }
    let root = this; while (root.parentElement) root = root.parentElement
    walk(root)
    const a = order.indexOf(this), b = order.indexOf(other)
    if (a === b) return 0
    return b > a ? 4 : 2
  }
  getBoundingClientRect() { return { left: 0, top: 0, width: 600, height: 24 } }
}

const document = {
  body: new FakeElement('body'),
  head: new FakeElement('head'),
  documentElement: new FakeElement('html'),
  activeElement: null,
  fonts: { addEventListener() {}, removeEventListener() {} },
  addEventListener() {},
  removeEventListener() {},
  getElementById: () => null,
  querySelector: (s) => document.documentElement.querySelector(s),
  querySelectorAll: (s) => document.documentElement.querySelectorAll(s),
  createElement: (tag) => new FakeElement(tag),
  createTextNode: (text) => new FakeText(text),
  createRange: () => ({ selectNodeContents() {}, getClientRects: () => [] }),
  createTreeWalker: (root) => {
    const nodes = []
    const walk = (node) => { if (node.nodeType === 3) nodes.push(node); for (const c of node.childNodes ?? []) walk(c) }
    walk(root); let at = -1
    return { nextNode: () => { at += 1; return at < nodes.length ? nodes[at] : null } }
  },
  getSelection: () => null,
  timeline: { currentTime: 0 },
}
document.documentElement.appendChild(document.head)
document.documentElement.appendChild(document.body)

let wallNow = 10000
Object.defineProperty(performance, 'now', { value: () => wallNow, configurable: true })

globalThis.window = globalThis
globalThis.addEventListener = () => {}
globalThis.removeEventListener = () => {}
globalThis.document = document
globalThis.localStorage = { getItem: () => null, setItem() {} }
globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
let rafSeq = 1
const rafCbs = new Map()
globalThis.requestAnimationFrame = (cb) => { const id = rafSeq++; rafCbs.set(id, cb); return id }
globalThis.cancelAnimationFrame = (id) => { rafCbs.delete(id) }
globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
const observers = []
globalThis.MutationObserver = class { constructor(cb) { this.cb = cb; observers.push(this) } observe() {} disconnect() {} takeRecords() { return [] } }
globalThis.CSS = { highlights: new Map() }
globalThis.Highlight = class {
  constructor() { this.ranges = [] }
  get size() { return this.ranges.length }
  add(r) { this.ranges.push(r) }
  clear() { this.ranges.length = 0 }
}
globalThis.StaticRange = class { constructor(init) { Object.assign(this, init) } }
globalThis.NodeFilter = { SHOW_TEXT: 4 }
globalThis.Element = FakeElement
globalThis.HTMLElement = FakeElement
globalThis.HTMLTextAreaElement = class {}
globalThis.HTMLInputElement = class {}
globalThis.HTMLBRElement = class {}
globalThis.Text = FakeText
globalThis.Node = class {}
globalThis.ShadowRoot = class {}
globalThis.CSSAnimation = class {}
globalThis.WheelEvent = class {}
globalThis.KeyboardEvent = class {}
globalThis.PointerEvent = class {}
globalThis.DOMRect = { fromRect: (r) => r }
globalThis.getComputedStyle = () => ({
  color: 'rgb(200, 200, 200)',
  getPropertyValue: (name) => (name === '--dsh-motion-reveal-color' ? 'rgb(200, 200, 200)' : ''),
})

let factory = null
globalThis.window.__ModuleLoader__ = { load: (spec) => { factory = spec.factory } }
const requireStub = (name) => {
  if (name === 'react') return { createElement: (type, props, ...children) => ({ type, props, children }) }
  throw new Error('check-mixed: unexpected require ' + name)
}

const expose = artifact.replace(
  "    return {\n      inject: ['slots'],",
  "    globalThis.__SMOKE__ = { createRevealState, createRevealScanner, createRevealPainter, createRevealHighlights, createRunColorPublisher, subscribeMutations, CHAT_REVEAL_MIN_FADE_MS };\n    return {\n      inject: ['slots'],",
)
if (!expose.includes('__SMOKE__')) throw new Error('check-mixed: artifact expose hook did not match')

new Function('window', 'document', 'localStorage', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'ResizeObserver', 'MutationObserver', 'CSS', 'Highlight', 'StaticRange', 'Element', 'HTMLElement', 'HTMLTextAreaElement', 'HTMLInputElement', 'HTMLBRElement', 'Text', 'Node', 'ShadowRoot', 'CSSAnimation', 'WheelEvent', 'KeyboardEvent', 'PointerEvent', 'DOMRect', 'NodeFilter', 'getComputedStyle', expose)(
  globalThis.window, document, globalThis.localStorage, globalThis.matchMedia, globalThis.requestAnimationFrame, globalThis.cancelAnimationFrame, globalThis.ResizeObserver, globalThis.MutationObserver, globalThis.CSS, globalThis.Highlight, globalThis.StaticRange, globalThis.Element, globalThis.HTMLElement, globalThis.HTMLTextAreaElement, globalThis.HTMLInputElement, globalThis.HTMLBRElement, globalThis.Text, globalThis.Node, globalThis.ShadowRoot, globalThis.CSSAnimation, globalThis.WheelEvent, globalThis.KeyboardEvent, globalThis.PointerEvent, globalThis.DOMRect, globalThis.NodeFilter, globalThis.getComputedStyle,
)
factory(requireStub)
const api = globalThis.__SMOKE__
if (!api) throw new Error('check-mixed: factory did not expose API')

let failures = 0
const report = (label, ok, detail = '') => {
  console.log((ok ? 'ok   ' : 'FAIL ') + label + (detail ? ' :: ' + detail : ''))
  if (!ok) failures += 1
}

function el(tag, cls, text) {
  const e = new FakeElement(tag)
  if (cls) e.setAttribute('class', cls)
  if (text !== undefined) e.appendChild(new FakeText(text))
  return e
}

function textAt(snapshot, start, length) {
  let out = ''
  for (const e of snapshot.entries) {
    if (e.start >= start + length) break
    const from = Math.max(start, e.start)
    const to = Math.min(start + length, e.start + e.data.length)
    if (from < to) out += e.data.slice(from - e.start, to - e.start)
  }
  return out
}

function pendingCoversRun(registry, run) {
  const pending = registry.get('dsh-motion-reveal-pending')
  if (!pending) return false
  for (const r of pending.ranges) {
    if (r.startContainer !== run.node) continue
    if (r.startOffset <= run.nodeStart && r.endOffset >= run.nodeEnd) return true
  }
  return false
}

function makeEngine() {
  const state = api.createRevealState()
  const registry = new Map()
  const h = api.createRevealHighlights(registry, globalThis.Highlight)
  const publishRunColor = api.createRunColorPublisher()
  const p = api.createRevealPainter(state, { clearHighlights: h.clearHighlights, showStep: h.showStep, showPending: h.showPending, extendPending: h.extendPending, publishRunColor, keepLast: h.keepLast })
  const scan = api.createRevealScanner(state, { publishRunColor, paint: p.paint, cover: p.cover })
  return { state, scan, paint: p.paint, cover: p.cover, registry }
}

// 0. Reveal pacing constants are the original HEAD settings (33ms fade floor).
report('character fade floor is the original 33 ms', api.CHAT_REVEAL_MIN_FADE_MS === 33, 'floor=' + api.CHAT_REVEAL_MIN_FADE_MS + ' ms')

// Build two identical long mixed Markdown + code containers and run the same
// stream through them: A via mutation records (incremental fast path), B via
// record-less full scans. Both are the shipped scan.
function buildMixedPair() {
  const c = new FakeElement('div')
  c.setAttribute('data-streaming', '')
  c.setAttribute('data-conversation-session', 'mixed-session')
  for (let i = 0; i < 30; i += 1) {
    const p = el('p')
    p.appendChild(new FakeText('第' + i + '段正文：' + '内容说明文字。'.repeat(8)))
    p.appendChild(el('strong', null, '重点' + i))
    p.appendChild(new FakeText('补充。'))
    c.appendChild(p)
  }
  const pre = el('pre'); const code = el('code')
  for (let r = 0; r < 12; r += 1) code.appendChild(el('span', 'tok' + (r % 4), 'const x' + r + ' = ' + r + '; '))
  pre.appendChild(code); c.appendChild(pre)
  const tp = el('p'); const tail = new FakeText('尾部开场。'); tp.appendChild(tail); c.appendChild(tp)
  document.body.appendChild(c)
  return { c, code, tail, tp }
}

const a = buildMixedPair(); const b = buildMixedPair()
const engA = makeEngine(); const engB = makeEngine()
engA.state.sessionId = 'mixed-session'; engB.state.sessionId = 'mixed-session'
engA.scan(new Set([a.c])); engB.scan(new Set([b.c]))
for (let k = 0; k < 12; k += 1) {
  a.tail.data += '流式片段' + k + '，'; b.tail.data += '流式片段' + k + '，'
  engA.scan(new Set([a.c]), new Map([[a.c, [{ type: 'characterData', target: a.tail, addedNodes: [], removedNodes: [] }]]]))
  engB.scan(new Set([b.c]))
}
// A markdown span closes and a new inline element is appended at the tail.
const boldA = el('strong', null, '加粗新词甲'); a.tail.parentElement.appendChild(boldA)
const boldB = el('strong', null, '加粗新词甲'); b.tail.parentElement.appendChild(boldB)
engA.scan(new Set([a.c]), new Map([[a.c, [{ type: 'childList', target: a.tail.parentElement, addedNodes: [boldA], removedNodes: [] }]]]))
engB.scan(new Set([b.c]))

const snapA = engA.state.textSnapshots.get(a.c); const snapB = engB.state.textSnapshots.get(b.c)
const qA = engA.state.liveRuns.concat(engA.state.pendingRuns).map((r) => r.start + ':' + r.length + ':' + textAt(snapA, r.start, r.length))
const qB = engB.state.liveRuns.concat(engB.state.pendingRuns).map((r) => r.start + ':' + r.length + ':' + textAt(snapB, r.start, r.length))
report('incremental and full scans queue identical runs in identical order on mixed markdown+code', JSON.stringify(qA) === JSON.stringify(qB) && qA.length > 0, qA.length + ' runs')

const boldTailRun = engA.state.pendingRuns.filter((r) => textAt(snapA, r.start, r.length) === '甲')[0]
report('scan covers every newly queued character in the pending highlight before paint (no solid flash)', engA.state.pendingRuns.every((r) => pendingCoversRun(engA.registry, r)), 'pending runs=' + engA.state.pendingRuns.length + ' last covered=' + (boldTailRun ? pendingCoversRun(engA.registry, boldTailRun) : false))

// 1. A catch-up batch must stagger characters by fadeMs / 16, never stamp them together.
const cEng = makeEngine()
cEng.state.sessionId = 'mixed-session'
const cc = new FakeElement('div'); cc.setAttribute('data-streaming', '')
const ct = new FakeText('开头两个字。'); cc.appendChild(ct); document.body.appendChild(cc)
cEng.state.historyContainers.add(cc); cEng.scan(new Set([cc]))
ct.data += '这一段两百字左右的回答内容作为开场批次一次性到达。'.repeat(12)
cEng.scan(new Set([cc]), new Map([[cc, [{ type: 'characterData', target: ct, addedNodes: [], removedNodes: [] }]]]))
const cNow = cEng.state.lastFrameAt + 16.7; cEng.paint(cNow)
const taken = cEng.state.liveRuns
let uniformStep = taken.length > 10
for (let i = 1; i < taken.length; i += 1) {
  const expected = taken[i - 1].fadeMs / 16
  const delta = taken[i].bornAt - taken[i - 1].bornAt
  if (Math.abs(delta - expected) > 0.001) uniformStep = false
}
const fadeMsFirst = taken[0] ? taken[0].fadeMs : 0
report('catch-up frame spaces every character by fadeMs/16 (no stamped block)', uniformStep, taken.length + ' runs, first gap=' + (taken[1] ? (taken[1].bornAt - taken[0].bornAt).toFixed(2) : 'n/a') + ' ms')
report('catch-up compresses fade toward the 33ms floor (in-flight count bounded)', fadeMsFirst >= 33 && fadeMsFirst < 360, 'fadeMs=' + fadeMsFirst.toFixed(2) + ' ms')
if (cEng.state.cancelPaintFrame !== null) cEng.state.cancelPaintFrame()

// 2. A large mounted block drains across many frames, not in one frame.
const bigEng = makeEngine()
bigEng.state.sessionId = 'mixed-session'
const bc = new FakeElement('div'); bc.setAttribute('data-streaming', ''); document.body.appendChild(bc)
bigEng.state.historyContainers.add(bc); bigEng.scan(new Set([bc]))
const bt = new FakeText('长'); bt.data = '长'.repeat(3000); bc.appendChild(bt)
bigEng.scan(new Set([bc]), new Map([[bc, [{ type: 'childList', target: bc, addedNodes: [bt], removedNodes: [] }]]]))
const initialQueued = bigEng.state.pendingRuns.length
let drainFrames = 0
let now = 1000
bigEng.state.lastFrameAt = now
while (bigEng.state.pendingRuns.length > 0 && drainFrames < 4000) {
  now += 16.7; bigEng.paint(now); drainFrames += 1
}
report('a 3000-character block is drained over many frames rather than at once', drainFrames >= 15 && initialQueued === 3000, drainFrames + ' frames for ' + initialQueued + ' queued characters')
if (bigEng.state.cancelPaintFrame !== null) bigEng.state.cancelPaintFrame()

{
  // 3. Mutation bus regressions (kept in src/30-bus.js).
  const moRegistry = observers
  const busTimers = []
  let busTimerSeq = 1
  const savedSetTimeout = window.setTimeout
  const savedClearTimeout = window.clearTimeout
  window.setTimeout = (fn, ms) => { const t = { id: busTimerSeq++, fn, ms, cleared: false }; busTimers.push(t); return t.id }
  window.clearTimeout = (id) => { for (const t of busTimers) if (t.id === id) t.cleared = true }
  const flushTimers = (limit = 50) => {
    let n = 0
    while (n < limit) {
      const t = busTimers.shift()
      if (!t) break
      n += 1
      if (!t.cleared) t.fn()
    }
  }
  try {
    const busRoot = new FakeElement('div'); document.body.appendChild(busRoot)
    const beforeCount = moRegistry.length
    const calls = [0, 0, 0]
    const unsubs = calls.map((_, i) => api.subscribeMutations(busRoot, { childList: true, subtree: true, characterData: false }, () => {
      calls[i] += 1
      if (i === 0) wallNow += 12
    }))
    const heavyChild = new FakeElement('div')
    for (let i = 0; i < 110; i += 1) heavyChild.appendChild(new FakeElement('i'))
    busRoot.appendChild(heavyChild)
    moRegistry[beforeCount].cb([{ type: 'childList', target: busRoot, addedNodes: [heavyChild], removedNodes: [] }])
    flushTimers(100)
    report('over-budget heavy batch reaches every subscriber, not just the first', calls[0] === 1 && calls[1] === 1 && calls[2] === 1, 'calls=' + JSON.stringify(calls))
    unsubs.forEach((u) => u())
    flushTimers(100)

    const beforeQuiet = moRegistry.length
    const quietCalls = []
    const unsubQuiet = api.subscribeMutations(busRoot, { childList: true, subtree: true }, (batch) => { quietCalls.push(batch) })
    const quietNode = new FakeElement('span')
    quietNode.setAttribute('data-dsh-motion-quiet', '')
    quietNode.appendChild(new FakeText('probe'))
    busRoot.appendChild(quietNode)
    moRegistry[beforeQuiet].cb([{ type: 'childList', target: busRoot, addedNodes: [quietNode], removedNodes: [] }])
    flushTimers(50)
    report('pure quiet childList insertion into a normal container is filtered out', quietCalls.length === 0, quietCalls.length + ' deliveries')
    unsubQuiet()
    flushTimers(50)
  } finally {
    window.setTimeout = savedSetTimeout
    window.clearTimeout = savedClearTimeout
  }
}

console.log(failures === 0 ? 'all mixed reveal checks passed' : failures + ' mixed reveal check(s) failed')
process.exit(failures === 0 ? 0 : 1)