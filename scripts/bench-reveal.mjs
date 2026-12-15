/**
 * Measure the reveal scan's cost per streamed piece against a container shaped
 * like a real answer: markdown renders one text node per paragraph, phrase and
 * code span, so a long answer holds hundreds of them and a piece of the stream
 * appends to the last one.
 *
 * Both arms run the shipped scan. The difference is what the engine hands it:
 * with the batch's mutation records it reuses the text index, and without them
 * it rebuilds it — the walk over every text node of the container, which is what
 * a stream paid per piece before the incremental path existed.
 */
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const artifact = await readFile(resolve(here, '..', 'client.js'), 'utf8')

const NODES = Number(process.env.BENCH_NODES ?? 300)
const PIECES = Number(process.env.BENCH_PIECES ?? 300)
const CHUNK = '这是一段流式到达的回答正文，长度足以覆盖一次扫描。'

class FakeText {
  constructor(data) { this.data = data; this.parentElement = null; this.isConnected = true; this.nodeType = 3 }
}
class FakeElement {
  constructor(tag) {
    this.tagName = tag
    this.childNodes = []
    this.attributes = new Map()
    this.style = { setProperty() {}, removeProperty() {} }
    this.isConnected = true
    this.parentElement = null
    this.className = ''
    this.nodeType = 1
  }
  appendChild(node) { this.childNodes.push(node); node.parentElement = this; return node }
  setAttribute(k, v) { this.attributes.set(k, v) }
  getAttribute(k) { return this.attributes.get(k) ?? null }
  hasAttribute(k) { return this.attributes.has(k) }
  removeAttribute(k) { this.attributes.delete(k) }
  matches() { return true }
  closest(selector) { return selector === '[data-streaming]' && this.attributes.has('data-streaming') ? this : null }
  querySelector() { return null }
  querySelectorAll() { return [] }
  contains() { return false }
  getBoundingClientRect() { return { left: 0, top: 0, width: 10, height: 10 } }
}

/** A container with NODES text nodes, the last one being the one the stream appends to. */
function buildContainer() {
  const container = new FakeElement('div')
  container.setAttribute('data-streaming', '')
  for (let index = 0; index < NODES - 1; index += 1) {
    container.appendChild(new FakeText('第' + index + '段正文，渲染成独立的文本节点。'))
  }
  const tail = new FakeText('开场白。')
  container.appendChild(tail)
  return { container, tail }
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
  querySelector: () => null,
  querySelectorAll: () => [],
  createElement: (tag) => new FakeElement(tag),
  createTextNode: (text) => new FakeText(text),
  createRange: () => ({ selectNodeContents() {}, getClientRects: () => [] }),
  createTreeWalker: (root) => {
    const nodes = []
    const walk = (node) => {
      if (node instanceof FakeText) nodes.push(node)
      for (const child of node.childNodes ?? []) walk(child)
    }
    walk(root)
    let at = -1
    return { nextNode: () => { at += 1; return at < nodes.length ? nodes[at] : null } }
  },
  getSelection: () => null,
  timeline: { currentTime: 0 },
}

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
globalThis.Highlight = class { constructor() { this.size = 0 } add() { this.size += 1 } clear() { this.size = 0 } }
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
  throw new Error('bench: unexpected require ' + name)
}

// The scan lives inside the factory's closure, so it is handed out from there.
const expose = artifact.replace(
  "    return {\n      inject: ['slots'],",
  "    globalThis.__SMOKE__ = { createRevealState, createRevealScanner, createRevealPainter, createRevealHighlights, createRunColorPublisher };\n    return {\n      inject: ['slots'],",
)
if (!expose.includes('__SMOKE__')) throw new Error('bench: the artifact shape changed; the expose hook did not match')

new Function('window', 'document', 'localStorage', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'ResizeObserver', 'MutationObserver', 'CSS', 'Highlight', 'StaticRange', 'Element', 'HTMLElement', 'HTMLTextAreaElement', 'HTMLInputElement', 'HTMLBRElement', 'Text', 'Node', 'ShadowRoot', 'CSSAnimation', 'WheelEvent', 'KeyboardEvent', 'PointerEvent', 'DOMRect', 'NodeFilter', 'getComputedStyle', expose)(
  globalThis.window, document, globalThis.localStorage, globalThis.matchMedia, globalThis.requestAnimationFrame, globalThis.cancelAnimationFrame, globalThis.ResizeObserver, globalThis.MutationObserver, globalThis.CSS, globalThis.Highlight, globalThis.StaticRange, globalThis.Element, globalThis.HTMLElement, globalThis.HTMLTextAreaElement, globalThis.HTMLInputElement, globalThis.HTMLBRElement, globalThis.Text, globalThis.Node, globalThis.ShadowRoot, globalThis.CSSAnimation, globalThis.WheelEvent, globalThis.KeyboardEvent, globalThis.PointerEvent, globalThis.DOMRect, globalThis.NodeFilter, globalThis.getComputedStyle,
)
factory(requireStub)

const api = globalThis.__SMOKE__
if (api === undefined) throw new Error('bench: the factory did not expose its scan')

function makeScan(container) {
  const state = api.createRevealState()
  const registry = new Map()
  const { clearHighlights, showStep, showPending, extendPending, keepLast } = api.createRevealHighlights(registry, globalThis.Highlight)
  const publishRunColor = api.createRunColorPublisher()
  const { paint: paint, cover: cover } = api.createRevealPainter(state, { clearHighlights, showStep, showPending, extendPending, publishRunColor, keepLast })
  const scan = api.createRevealScanner(state, { publishRunColor, paint, cover })
  return { state, scan, container }
}

/** Run one arm: withRecords reuses the index, without it rebuilds it. */
function run(withRecords) {
  const { container, tail } = buildContainer()
  const { state, scan } = makeScan(container)
  // The first sight counts as the start of an answer only when it is short; a
  // container that already holds a long answer is history, so the arm starts
  // from a fresh short tail and the opening piece is scanned in.
  scan(new Set([container]))
  const started = performance.now()
  for (let piece = 0; piece < PIECES; piece += 1) {
    tail.data += CHUNK
    const records = withRecords
      ? new Map([[container, [{ type: 'characterData', target: tail, addedNodes: [], removedNodes: [] }]]])
      : undefined
    scan(new Set([container]), records)
  }
  const ms = performance.now() - started
  return { ms, chars: tail.data.length, runs: state.liveRuns.length }
}

// Each arm is short — tens of milliseconds — so one arm's time is at the mercy of
// whatever else the process does in that moment: a collection, a tiering step, a
// timer. Measured once, the same build gave a ratio of 1.0x on one run and 3.9x on
// the next. So the arms are interleaved several times and each reports its median,
// and the first round is dropped: it carries the JIT warm-up, which would otherwise
// be charged to whichever arm happened to run first.
const ROUNDS = Number(process.env.BENCH_ROUNDS ?? 7)
const rebuildTimes = []
const incrementalTimes = []
for (let round = 0; round < ROUNDS; round += 1) {
  // Alternate which arm goes first, so a drift across the run cannot favour one.
  const first = round % 2 === 0 ? false : true
  for (const withRecords of [first, !first]) {
    const result = run(withRecords)
    if (round === 0) continue
    ;(withRecords ? incrementalTimes : rebuildTimes).push(result.ms)
  }
}
const median = (list) => {
  const sorted = [...list].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}
const rebuildMs = median(rebuildTimes)
const incrementalMs = median(incrementalTimes)
const chars = rebuildTimes.length === 0 ? 0 : PIECES * CHUNK.length

console.log('container: ' + NODES + ' text nodes, ' + PIECES + ' streamed pieces of ' + CHUNK.length + ' chars')
console.log('answer length reached: ' + chars + ' chars')
console.log('rounds: ' + (ROUNDS - 1) + ' measured per arm, interleaved, first round dropped as warm-up')
console.log('')
console.log('index rebuilt per piece : ' + rebuildMs.toFixed(1) + ' ms total, ' + (rebuildMs / PIECES).toFixed(3) + ' ms/piece')
console.log('index reused per piece  : ' + incrementalMs.toFixed(1) + ' ms total, ' + (incrementalMs / PIECES).toFixed(3) + ' ms/piece')
console.log('ratio                   : ' + (rebuildMs / incrementalMs).toFixed(1) + 'x')
