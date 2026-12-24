/**
 * Reveal pacing benchmark: catch-up speed, lag under frame drops, and birth-order
 * inversions (characters appearing solid while earlier characters are still faint).
 *
 * Drives the real requestAnimationFrame -> 20-frame -> paint loop with a simulated
 * wall clock shared by performance.now() and rAF timestamps, so arrivalCps, idleMs
 * and fade clock behave as on a real browser. BENCH_ARTIFACT selects client.js.
 */
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const artifact = await readFile(process.env.BENCH_ARTIFACT ? resolve(here, '..', process.env.BENCH_ARTIFACT) : resolve(here, '..', 'client.js'), 'utf8')

class FakeText {
  constructor(data) { this.data = data; this.parentElement = null; this.nodeType = 3 }
  get isConnected() { let n = this; while (n.parentElement) n = n.parentElement; return n === document.documentElement }
}
class FakeElement {
  constructor(tag) {
    this.tagName = tag.toUpperCase(); this.childNodes = []; this.attributes = new Map()
    this.style = { setProperty() {}, removeProperty() {} }; this.parentElement = null
    this.nodeType = 1
  }
  get isConnected() { let n = this; while (n.parentElement) n = n.parentElement; return n === document.documentElement }
  appendChild(node) { if (node.parentElement) node.parentElement.removeChild(node); this.childNodes.push(node); node.parentElement = this; return node }
  setAttribute(k, v) { this.attributes.set(k, String(v)) }
  getAttribute(k) { return this.attributes.has(k) ? this.attributes.get(k) : null }
  hasAttribute(k) { return this.attributes.has(k) }
  removeAttribute(k) { this.attributes.delete(k) }
  matches(s) { return s === '[data-streaming]' ? this.attributes.has('data-streaming') : false }
  closest() { return null }
  contains(n) { for (let x = n; x; x = x.parentElement) if (x === this) return true; return false }
  querySelector() { return null }
  querySelectorAll(s) {
    const out = []
    const walk = (node) => { for (const c of node.childNodes) if (c.nodeType === 1) { if (c.matches(s)) out.push(c); walk(c) } }
    walk(this); return out
  }
  getBoundingClientRect() { return { left: 0, top: 0, width: 600, height: 24 } }
}

const document = {
  body: new FakeElement('body'), head: new FakeElement('head'), documentElement: new FakeElement('html'),
  activeElement: null, fonts: { addEventListener() {}, removeEventListener() {} },
  addEventListener() {}, removeEventListener() {}, getElementById: () => null,
  querySelector: () => null, querySelectorAll: (s) => document.documentElement.querySelectorAll(s),
  createElement: (t) => new FakeElement(t), createTextNode: (t) => new FakeText(t),
  createRange: () => ({ selectNodeContents() {}, getClientRects: () => [] }),
  createTreeWalker: () => ({ nextNode: () => null }), getSelection: () => null, timeline: { currentTime: 0 },
}
document.documentElement.appendChild(document.head)
document.documentElement.appendChild(document.body)

let simNow = 5000
Object.defineProperty(performance, 'now', { value: () => simNow, configurable: true })

const rafQueue = new Map()
let rafId = 1
globalThis.window = globalThis
globalThis.addEventListener = () => {}
globalThis.removeEventListener = () => {}
globalThis.document = document
globalThis.localStorage = { getItem: () => null, setItem() {} }
globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
globalThis.requestAnimationFrame = (cb) => { const id = rafId++; rafQueue.set(id, cb); return id }
globalThis.cancelAnimationFrame = (id) => { rafQueue.delete(id) }
globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
globalThis.MutationObserver = class { observe() {} disconnect() {} }
globalThis.CSS = { highlights: new Map() }
globalThis.Highlight = class { constructor() { this.s = new Set() } get size() { return this.s.size } add(x) { this.s.add(x) } clear() { this.s.clear() } }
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
if (!expose.includes('__SMOKE__')) throw new Error('pacing: expose hook mismatch')
new Function('window', 'document', 'localStorage', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'ResizeObserver', 'MutationObserver', 'CSS', 'Highlight', 'StaticRange', 'Element', 'HTMLElement', 'HTMLTextAreaElement', 'HTMLInputElement', 'HTMLBRElement', 'Text', 'Node', 'ShadowRoot', 'CSSAnimation', 'WheelEvent', 'KeyboardEvent', 'PointerEvent', 'DOMRect', 'NodeFilter', 'getComputedStyle', expose)(
  globalThis.window, document, globalThis.localStorage, globalThis.matchMedia, globalThis.requestAnimationFrame, globalThis.cancelAnimationFrame, globalThis.ResizeObserver, globalThis.MutationObserver, globalThis.CSS, globalThis.Highlight, globalThis.StaticRange, globalThis.Element, globalThis.HTMLElement, globalThis.HTMLTextAreaElement, globalThis.HTMLInputElement, globalThis.HTMLBRElement, globalThis.Text, globalThis.Node, globalThis.ShadowRoot, globalThis.CSSAnimation, globalThis.WheelEvent, globalThis.KeyboardEvent, globalThis.PointerEvent, globalThis.DOMRect, globalThis.NodeFilter, globalThis.getComputedStyle,
)
factory((n) => { if (n === 'react') return { createElement: (t, p, ...c) => ({ t, p, c }) }; throw new Error(n) })
const api = globalThis.__SMOKE__

const CHARS = '一二三四五六七八九十甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥天地玄黄宇宙洪荒日月盈昃辰宿列张寒来暑往秋收冬藏'

function makeWorld() {
  const state = api.createRevealState()
  const registry = new Map()
  const h = api.createRevealHighlights(registry, globalThis.Highlight)
  const publishRunColor = api.createRunColorPublisher()
  const p = api.createRevealPainter(state, { clearHighlights: h.clearHighlights, showStep: h.showStep, showPending: h.showPending, extendPending: h.extendPending, publishRunColor, keepLast: h.keepLast })
  const scan = api.createRevealScanner(state, { publishRunColor, paint: p.paint, cover: p.cover })
  state.sessionId = 'pacing'
  const container = new FakeElement('div')
  container.setAttribute('data-streaming', '')
  container.setAttribute('data-conversation-session', 'pacing')
  const tail = new FakeText('')
  container.appendChild(tail)
  document.body.appendChild(container)
  return { state, scan, container, tail, seq: 0 }
}

function unseenChars(state) {
  let n = 0
  for (const r of state.pendingRuns) n += r.length
  for (const r of state.liveRuns) if (r.bornAt > state.clock) n += r.length
  return n
}

function pendingChars(state) {
  let n = 0
  for (const r of state.pendingRuns) n += r.length
  return n
}

function runFrameClock(w) {
  // Run the engine's real rAF callbacks scheduled by requestFrame (20-frame.js).
  const cbs = [...rafQueue.values()]
  rafQueue.clear()
  for (const cb of cbs) cb(simNow)
  // Tag freshly stamped runs with a sequence order for inversion checks.
  for (const r of w.state.liveRuns) {
    if (r.__seq === undefined) r.__seq = w.seq++
  }
}

function orderInversionsNow(w) {
  // Pairs where a later character in text has progressed further along its fade
  // than an earlier one (progress = clamp((clock - bornAt)/fadeMs, 0, 1)).
  const vis = w.state.liveRuns.filter((r) => r.__seq !== undefined)
  const bySeq = vis.slice().sort((a, b) => a.__seq - b.__seq)
  const arr = bySeq.map((r) => (r.bornAt > w.state.clock ? 0 : Math.max(0, Math.min(1, (w.state.clock - r.bornAt) / (r.fadeMs ?? 360)))))
  let inv = 0
  for (let i = 0; i + 1 < arr.length; i += 1) if (arr[i] < arr[i + 1] - 1e-6) inv += 1
  return inv
}

function simulateStream({ cps, durationMs, pattern, label }) {
  const w = makeWorld()
  w.state.sessionId = 'pacing'
  // Baseline scan so container is known and not treated as history on stream start.
  w.scan(new Set([w.container]))
  let t = simNow
  let arrived = 0
  let frac = 0
  let nextArrivalAt = t + 25
  let lastDrainMs = -1
  let sumLag = 0, maxLag = 0, lagSamples = 0
  let stallFrames = 0, activeFrames = 0
  let maxInv = 0, totalInv = 0
  const stepMs = 4 // fine simulation tick; rAF frames fire on schedule
  let nextFrameAt = t + (pattern === '60hz' ? 16.7 : 16.7)
  let frameIdx = 0
  const endAt = t + durationMs

  while (t < endAt + 6000) {
    const nextEvent = Math.min(t + stepMs, nextArrivalAt, nextFrameAt)
    t = nextEvent
    simNow = t
    w.state.clock = Math.max(w.state.clock, 0)
    // Deliver arrivals before frames at same timestamp
    while (nextArrivalAt <= t) {
      if (nextArrivalAt <= endAt) {
        frac += (cps * 25) / 1000
        const n = Math.floor(frac)
        frac -= n
        if (n > 0) {
          let s = ''
          for (let k = 0; k < n; k++) s += CHARS[(arrived + k) % CHARS.length]
          w.tail.data += s
          arrived += n
          w.scan(new Set([w.container]), new Map([[w.container, [{ type: 'characterData', target: w.tail, addedNodes: [], removedNodes: [] }]]]))
        }
      }
      nextArrivalAt += 25
    }
    if (nextFrameAt <= t) {
      const clockBefore = w.state.clock
      runFrameClock(w)
      const clockAfter = w.state.clock
      const unseen = unseenChars(w.state)
      const streaming = t <= endAt
      if (streaming) {
        sumLag += unseen; lagSamples += 1
        if (unseen > maxLag) maxLag = unseen
        if (unseen > 20) {
          activeFrames += 1
          // Characters whose fade started inside this frame interval
          let started = 0
          for (const r of w.state.liveRuns) if (r.bornAt >= clockBefore - 1 && r.bornAt <= clockAfter) started += r.length
          if (started === 0) stallFrames += 1
        }
      }
      const inv = orderInversionsNow(w)
      if (inv > maxInv) maxInv = inv
      totalInv += inv
      frameIdx += 1
      if (pattern === '60hz') nextFrameAt = t + 16.7
      else nextFrameAt = t + (frameIdx % 5 === 0 ? 55 : 16.7)
    }
    if (t >= endAt && !w.__drainedAt && pendingChars(w.state) === 0) w.__drainedAt = t - endAt
  }
  return {
    label,
    meanLag: sumLag / Math.max(1, lagSamples),
    maxLag,
    stallPct: (stallFrames / Math.max(1, activeFrames)) * 100,
    drainMs: w.__drainedAt ?? -1,
    maxInv,
  }
}

function simulateBurst({ burstChars, cpsAfter = 80, label }) {
  const w = makeWorld()
  w.scan(new Set([w.container]))
  let t = simNow
  let nextFrameAt = t + 16.7
  const duration = 8000
  let burstDrainedMs = -1
  let maxLag = 0
  let maxInv = 0
  let frameIdx = 0
  let frac = 0, lastArrivalAt = t, arrivedAfter = 0
  for (let elapsed = 0; elapsed < duration; elapsed += 2) {
    t += 2
    simNow = t
    if (elapsed === 0) {
      let s = ''
      for (let i = 0; i < burstChars; i++) s += CHARS[i % CHARS.length]
      const blockEl = new FakeElement('pre')
      blockEl.appendChild(new FakeText(s))
      w.container.appendChild(blockEl)
      w.scan(new Set([w.container]), new Map([[w.container, [{ type: 'childList', target: w.container, addedNodes: [blockEl], removedNodes: [] }]]]))
    }
    while (nextFrameAt <= t) {
      nextFrameAt += 16.7
      runFrameClock(w)
      frameIdx += 1
      let back = 0
      for (const r of w.state.pendingRuns) back += r.length
      if (back > maxLag) maxLag = back
      if (burstDrainedMs === -1 && pendingChars(w.state) < burstChars * 0.15) burstDrainedMs = elapsed
      const inv = orderInversionsNow(w)
      if (inv > maxInv) maxInv = inv
    }
  }
  void arrivedAfter; void frac; void cpsAfter; void lastArrivalAt
  return { label, burstDrainedMs, maxLag, maxInv }
}

const results = []
results.push(simulateStream({ cps: 80, durationMs: 8000, pattern: '60hz', label: '稳态 80 cps @ 60Hz' }))
results.push(simulateStream({ cps: 220, durationMs: 8000, pattern: '60hz', label: '快流 220 cps @ 60Hz' }))
results.push(simulateStream({ cps: 80, durationMs: 8000, pattern: 'janky', label: '稳态 80 cps @ 周期性 55ms 长帧' }))
results.push(simulateStream({ cps: 220, durationMs: 8000, pattern: 'janky', label: '快流 220 cps @ 周期性 55ms 长帧' }))
results.push(simulateBurst({ burstChars: 200, label: '开场段落 200 字一次性到达' }))
results.push(simulateBurst({ burstChars: 1500, label: '代码块/表格 1500 字一次性到达' }))

console.log('artifact: ' + (process.env.BENCH_ARTIFACT || 'client.js'))
for (const r of results) {
  if ('meanLag' in r) {
    console.log(r.label + ': meanUnseen=' + r.meanLag.toFixed(1) + ' chars, maxUnseen=' + r.maxLag + ', lagged-frame zero-start=' + r.stallPct.toFixed(1) + '%, queueDrain=' + r.drainMs.toFixed(0) + 'ms, maxOrderInversions=' + r.maxInv)
  } else {
    console.log(r.label + ': drainTo15%=' + r.burstDrainedMs + 'ms, maxPending=' + r.maxLag + ', maxOrderInversions=' + r.maxInv)
  }
}
console.log('pacing bench done')
