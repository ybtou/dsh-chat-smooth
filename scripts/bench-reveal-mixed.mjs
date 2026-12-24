/**
 * Mixed markdown + code benchmark for the character reveal engine.
 *
 * Measures scan + cover and paint cost against a long mixed answer (prose with
 * inline code/bold, a growing syntax-highlighted code block of thousands of
 * spans, and trailing prose) and reports fade coverage and continuity:
 * - fade coverage: share of new non-whitespace characters that entered the fade
 *   queue rather than appearing solid immediately.
 * - lost live runs: characters already mid-fade whose run disappeared without
 *   finishing (they snap to solid colour in one frame).
 *
 * BENCH_ARTIFACT points at another client.js to compare implementations.
 */
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const artifact = await readFile(process.env.BENCH_ARTIFACT ? resolve(here, '..', process.env.BENCH_ARTIFACT) : resolve(here, '..', 'client.js'), 'utf8')

function matchesSelector(element, selector) {
  return selector.split(',').some((part) => {
    const s = part.trim()
    const m = new RegExp('^\\[([^=\\]]+)(?:="([^"]*)")?\\]$').exec(s)
    if (m !== null) return m[2] === undefined ? element.attributes.has(m[1]) : element.getAttribute(m[1]) === m[2]
    return element.tagName === s.toUpperCase()
  })
}

class FakeText {
  constructor(data) { this.data = data; this.parentElement = null; this.nodeType = 3 }
  get isConnected() { let n = this; while (n.parentElement) n = n.parentElement; return n === document.documentElement }
}
class FakeElement {
  constructor(tag) {
    this.tagName = tag.toUpperCase(); this.childNodes = []; this.attributes = new Map()
    this.style = { setProperty() {}, removeProperty() {} }; this.parentElement = null
    this.className = ''; this.nodeType = 1
  }
  get isConnected() { let n = this; while (n.parentElement) n = n.parentElement; return n === document.documentElement }
  get childElementCount() { let c = 0; for (const n of this.childNodes) if (n.nodeType === 1) c += 1; return c }
  appendChild(node) { if (node.parentElement) node.parentElement.removeChild(node); this.childNodes.push(node); node.parentElement = this; return node }
  removeChild(node) { const at = this.childNodes.indexOf(node); if (at !== -1) this.childNodes.splice(at, 1); node.parentElement = null; return node }
  replaceChildren(...nodes) { for (const n of this.childNodes) n.parentElement = null; this.childNodes = []; for (const n of nodes) this.appendChild(n) }
  remove() { if (this.parentElement) this.parentElement.removeChild(this) }
  setAttribute(k, v) { this.attributes.set(k, String(v)) }
  getAttribute(k) { return this.attributes.has(k) ? this.attributes.get(k) : null }
  hasAttribute(k) { return this.attributes.has(k) }
  removeAttribute(k) { this.attributes.delete(k) }
  matches(s) { return matchesSelector(this, s) }
  closest(s) { for (let n = this; n !== null; n = n.parentElement) if (n instanceof FakeElement && n.matches(s)) return n; return null }
  contains(node) { for (let n = node; n !== null; n = n.parentElement) if (n === this) return true; return false }
  querySelectorAll(s) {
    const out = []
    const walk = (n) => { for (const c of n.childNodes) if (c.nodeType === 1) { if (c.matches(s)) out.push(c); walk(c) } }
    walk(this); return out
  }
  querySelector(s) { return this.querySelectorAll(s)[0] ?? null }
  compareDocumentPosition(other) {
    const order = []; const walk = (n) => { order.push(n); for (const c of n.childNodes ?? []) walk(c) }
    let r = this; while (r.parentElement) r = r.parentElement
    walk(r); const a = order.indexOf(this), b = order.indexOf(other)
    return a === b ? 0 : b > a ? 4 : 2
  }
  getBoundingClientRect() { return { left: 0, top: 0, width: 600, height: 24 } }
}

const document = {
  body: new FakeElement('body'), head: new FakeElement('head'), documentElement: new FakeElement('html'),
  activeElement: null, fonts: { addEventListener() {}, removeEventListener() {} },
  addEventListener() {}, removeEventListener() {}, getElementById: () => null,
  querySelector: (s) => document.documentElement.querySelector(s),
  querySelectorAll: (s) => document.documentElement.querySelectorAll(s),
  createElement: (t) => new FakeElement(t), createTextNode: (t) => new FakeText(t),
  createRange: () => ({ selectNodeContents() {}, getClientRects: () => [] }),
  createTreeWalker: (root) => {
    const nodes = []; const walk = (n) => { if (n.nodeType === 3) nodes.push(n); for (const c of n.childNodes ?? []) walk(c) }
    walk(root); let i = -1
    return { nextNode: () => { i += 1; return i < nodes.length ? nodes[i] : null } }
  },
  getSelection: () => null, timeline: { currentTime: 0 },
}
document.documentElement.appendChild(document.head)
document.documentElement.appendChild(document.body)

let clock = 10000
Object.defineProperty(performance, 'now', { value: () => clock, configurable: true })
const realNow = (() => { const desc = Object.getOwnPropertyDescriptor(performance, 'now'); return () => Number(process.hrtime.bigint()) / 1e6 })()

globalThis.window = globalThis
globalThis.addEventListener = () => {}
globalThis.removeEventListener = () => {}
globalThis.document = document
globalThis.localStorage = { getItem: () => null, setItem() {} }
globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
globalThis.requestAnimationFrame = () => 1
globalThis.cancelAnimationFrame = () => {}
globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
globalThis.MutationObserver = class { observe() {} disconnect() {} }
globalThis.CSS = { highlights: new Map() }
globalThis.Highlight = class { constructor() { this.r = [] } get size() { return this.r.length } add(x) { this.r.push(x) } clear() { this.r.length = 0 } }
globalThis.StaticRange = class { constructor(i) { Object.assign(this, i) } }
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
globalThis.getComputedStyle = () => ({ color: 'rgb(200, 200, 200)', getPropertyValue: () => 'rgb(200, 200, 200)' })

let factory = null
globalThis.window.__ModuleLoader__ = { load: (spec) => { factory = spec.factory } }
const expose = artifact.replace(
  "    return {\n      inject: ['slots'],",
  "    globalThis.__SMOKE__ = { createRevealState, createRevealScanner, createRevealPainter, createRevealHighlights, createRunColorPublisher };\n    return {\n      inject: ['slots'],",
)
if (!expose.includes('__SMOKE__')) throw new Error('bench-mixed: artifact hook mismatch')
new Function('window', 'document', 'localStorage', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'ResizeObserver', 'MutationObserver', 'CSS', 'Highlight', 'StaticRange', 'Element', 'HTMLElement', 'HTMLTextAreaElement', 'HTMLInputElement', 'HTMLBRElement', 'Text', 'Node', 'ShadowRoot', 'CSSAnimation', 'WheelEvent', 'KeyboardEvent', 'PointerEvent', 'DOMRect', 'NodeFilter', 'getComputedStyle', expose)(
  globalThis.window, document, globalThis.localStorage, globalThis.matchMedia, globalThis.requestAnimationFrame, globalThis.cancelAnimationFrame, globalThis.ResizeObserver, globalThis.MutationObserver, globalThis.CSS, globalThis.Highlight, globalThis.StaticRange, globalThis.Element, globalThis.HTMLElement, globalThis.HTMLTextAreaElement, globalThis.HTMLInputElement, globalThis.HTMLBRElement, globalThis.Text, globalThis.Node, globalThis.ShadowRoot, globalThis.CSSAnimation, globalThis.WheelEvent, globalThis.KeyboardEvent, globalThis.PointerEvent, globalThis.DOMRect, globalThis.NodeFilter, globalThis.getComputedStyle,
)
factory((n) => { if (n === 'react') return { createElement: (t, p, ...c) => ({ t, p, c }) }; throw new Error(n) })
const api = globalThis.__SMOKE__

function el(tag, cls, text) {
  const e = new FakeElement(tag)
  if (cls) e.setAttribute('class', cls)
  if (text !== undefined) e.appendChild(new FakeText(text))
  return e
}

/** Long pre-existing mixed transcript (~30k chars, ~1600 text nodes) plus live code + tail nodes. */
function buildLongContext() {
  const c = new FakeElement('div'); c.setAttribute('data-streaming', '')
  c.setAttribute('data-chat-flow', ''); c.setAttribute('data-conversation-session', 'bench')
  for (let i = 0; i < 120; i += 1) {
    const p = el('p')
    p.appendChild(new FakeText('第' + i + '段历史正文，包含足够多的汉字以便模拟长回答的段落与换行情况。'))
    p.appendChild(el('strong', null, '加粗关键词' + i))
    p.appendChild(new FakeText('后续普通文本说明。'))
    c.appendChild(p)
  }
  const pre = el('pre')
  const code = el('code')
  for (let l = 0; l < 90; l += 1) {
    const row = el('span', 'code-line')
    for (let t = 0; t < 12; t += 1) row.appendChild(el('span', 'tok' + (t % 8), 'let token_' + t + '_' + l + ' = value; '))
    code.appendChild(row)
  }
  pre.appendChild(code); c.appendChild(pre)
  const livePre = el('pre'); const liveCode = el('code')
  const liveLine = new FakeText('')
  liveCode.appendChild(liveLine); livePre.appendChild(liveCode); c.appendChild(livePre)
  const tailP = el('p'); const tail = new FakeText(''); tailP.appendChild(tail); c.appendChild(tailP)
  document.body.appendChild(c)
  return { c, code, liveLine, tail, tailP }
}

function makeEngine(container) {
  const state = api.createRevealState()
  const registry = new Map()
  const h = api.createRevealHighlights(registry, globalThis.Highlight)
  const publishRunColor = api.createRunColorPublisher()
  const p = api.createRevealPainter(state, { clearHighlights: h.clearHighlights, showStep: h.showStep, showPending: h.showPending, extendPending: h.extendPending, publishRunColor, keepLast: h.keepLast })
  const scan = api.createRevealScanner(state, { publishRunColor, paint: p.paint, cover: p.cover })
  state.sessionId = 'bench'
  state.historyContainers.add(container)
  scan(new Set([container]))
  return { state, scan, paint: p.paint }
}

function paintOnce(eng) {
  clock += 16.7
  eng.state.lastFrameAt = clock - 16.7
  eng.paint(clock)
}

function textOfNode(n) { return n.nodeType === 3 ? n.data : n.childNodes.map(textOfNode).join('') }

function countNonSpaceRuns(state) {
  let n = 0
  for (const r of state.pendingRuns) n += r.length
  for (const r of state.liveRuns) n += r.length
  return n
}

function runScenario(kind) {
  const f = buildLongContext()
  const eng = makeEngine(f.c)
  let prevLive = new Set(eng.state.liveRuns)
  let lostLive = 0
  let lostPending = 0
  let addedTotal = 0
  let scanMs = 0
  let paintMs = 0
  let frames = 0
  let maxFrameJsMs = 0

  const doScan = (recs) => {
    const pendingBefore = new Set(eng.state.pendingRuns)
    const t0 = realNow()
    eng.scan(new Set([f.c]), new Map([[f.c, recs]]))
    scanMs += realNow() - t0
    const after = new Set(eng.state.liveRuns.concat(eng.state.pendingRuns))
    for (const r of pendingBefore) if (!after.has(r)) lostPending += r.length
    addedTotal = countNonSpaceRuns(eng.state)
  }
  const doPaint = () => {
    const t0 = realNow()
    paintOnce(eng)
    const dt = realNow() - t0
    paintMs += dt
    frames += 1
    if (dt > maxFrameJsMs) maxFrameJsMs = dt
    const nextLive = new Set(eng.state.liveRuns)
    for (const r of prevLive) {
      if (nextLive.has(r)) continue
      const age = eng.state.clock - r.bornAt
      if (age < (r.fadeMs ?? 360)) lostLive += r.length
    }
    prevLive = nextLive
  }

  // Warm-up stream
  f.tail.data += '初始正文。'
  doScan([{ type: 'characterData', target: f.tail, addedNodes: [], removedNodes: [] }])
  for (let i = 0; i < 10; i += 1) doPaint()

  const baseAdded = addedTotal
  const startLost = lostLive

  if (kind === 'prose') {
    for (let p = 0; p < 400; p += 1) {
      f.tail.data += '流式正文片段' + (p % 10)
      doScan([{ type: 'characterData', target: f.tail, addedNodes: [], removedNodes: [] }])
      doPaint()
    }
  } else if (kind === 'inline') {
    let tailEl = f.tailP
    let tailNode = f.tail
    for (let p = 0; p < 250; p += 1) {
      if (p % 5 === 4) {
        // Markdown closes plain run and appends a bold or inline-code element at the tail.
        const tag = p % 10 === 4 ? 'strong' : 'code'
        const span = el(tag, null, '术语' + p)
        tailEl.appendChild(span)
        doScan([{ type: 'childList', target: tailEl, addedNodes: [span], removedNodes: [] }])
        tailNode = span.childNodes[0]
      } else {
        tailNode.data += '后续文本' + p
        doScan([{ type: 'characterData', target: tailNode, addedNodes: [], removedNodes: [] }])
      }
      doPaint()
    }
  } else if (kind === 'code') {
    // Stream a code line; syntax highlighter re-cuts it into token spans on many chunks,
    // then a plain append continues on the last token span.
    const row = f.liveLine.parentElement
    let lineNode = f.liveLine
    for (let p = 0; p < 300; p += 1) {
      lineNode.data += p % 4 === 0 ? 'return ' : 'item_' + p + ' + '
      if (p % 3 === 2) {
        const rowEl = lineNode.parentElement
        const removed = rowEl.childNodes.slice()
        // Gather full line text from DOM nodes
        const full = rowEl.textContent ?? removed.map((n) => textOfNode(n)).join('')
        const parts = []
        for (let i = 0; i < full.length; i += 4) parts.push(full.slice(i, i + 4))
        const newSpans = parts.map((t, i) => el('span', 'tok' + (i % 8), t))
        rowEl.replaceChildren(...newSpans)
        lineNode = newSpans[newSpans.length - 1].childNodes[0]
        doScan([{ type: 'childList', target: rowEl, addedNodes: newSpans, removedNodes: removed }])
      } else {
        doScan([{ type: 'characterData', target: lineNode, addedNodes: [], removedNodes: [] }])
      }
      doPaint()
    }
  } else if (kind === 'burst') {
    const block = el('div', 'table')
    for (let r = 0; r < 60; r += 1) block.appendChild(el('p', null, '表格第' + r + '行：单元格内容 alpha beta gamma delta'))
    f.tailP.parentElement.appendChild(block)
    doScan([{ type: 'childList', target: f.c, addedNodes: [block], removedNodes: [] }])
    // Let burst drain partially, then stream prose after it for 180 frames.
    for (let i = 0; i < 180; i += 1) {
      if (i % 2 === 0) {
        f.tail.data += '后续正文流动。'
        doScan([{ type: 'characterData', target: f.tail, addedNodes: [], removedNodes: [] }])
      }
      doPaint()
    }
    let drainFrames = 0
    while (eng.state.pendingRuns.length > 0 && drainFrames < 1200) { doPaint(); drainFrames += 1 }
  }

  // Drain remaining queue with frame clock so live runs finish naturally.
  let extra = 0
  while ((eng.state.pendingRuns.length > 0 || eng.state.liveRuns.length > 0) && extra < 1500) { doPaint(); extra += 1 }
  void baseAdded
  void startLost
  document.body.removeChild(f.c)
  return { scanMs, paintMs, frames, maxFrameJsMs, lostLive, lostPending, addedTotal }
}

const scenarios = [
  ['prose', '纯尾节点正文长流 (400 chunks)'],
  ['inline', '行内 Markdown 混合追加 (250 chunks)'],
  ['code', '代码块高亮反复重切节点 (300 chunks)'],
  ['burst', '大表格挂载后持续接正文 (240 chunks)'],
]

const ROUNDS = 5
for (const [key, label] of scenarios) {
  const runs = []
  for (let r = 0; r < ROUNDS; r += 1) {
    // Measure real wall time inside scenario (performance.now is mocked for engine pacing).
    const start = process.hrtime.bigint()
    const res = runScenario(key)
    res.wallMs = Number(process.hrtime.bigint() - start) / 1e6
    if (r > 0) runs.push(res)
  }
  const med = (pick) => { const a = runs.map(pick).sort((x, y) => x - y); return a[Math.floor(a.length / 2)] }
  const scanMs = med((x) => x.scanMs)
  const paintMs = med((x) => x.paintMs)
  const frames = med((x) => x.frames)
  const lostLive = med((x) => x.lostLive)
  const lostPending = med((x) => x.lostPending)
  const maxPaint = med((x) => x.maxFrameJsMs)
  console.log(label)
  console.log('  scan+cover total : ' + scanMs.toFixed(1) + ' ms  |  paint total: ' + paintMs.toFixed(1) + ' ms over ' + frames + ' frames (' + (paintMs / frames).toFixed(3) + ' ms/frame, max ' + maxPaint.toFixed(2) + ' ms)')
  console.log('  dropped queued ch: ' + lostPending + '  |  dropped mid-fade ch (unfinished): ' + lostLive)
}
