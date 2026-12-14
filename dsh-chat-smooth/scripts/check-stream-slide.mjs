/**
 * The stream glide must move scrollTop, never transform the flow column:
 * a transformed column inflates scrollHeight and the host pins that inflated
 * range. This drives the built vendor function with fake layout and frames.
 */
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const artifact = await readFile(resolve(here, '..', 'client.js'), 'utf8')

const resizeObservers = []
class ResizeObserver {
  constructor(callback) { this.callback = callback; this.targets = new Set(); resizeObservers.push(this) }
  observe(target) { this.targets.add(target) }
  unobserve(target) { this.targets.delete(target) }
  disconnect() { this.targets.clear() }
}
class MutationObserver {
  observe() {}
  disconnect() {}
  takeRecords() { return [] }
}
class FakeElement {
  constructor(tag) {
    this.tagName = tag
    this.nodeType = 1
    this.attributes = new Map()
    this.childNodes = []
    this.children = []
    this.isConnected = true
    this.parentElement = null
    this.style = { setProperty() {}, removeProperty() {} }
    this.lastElementChild = null
    this.scrollTop = 0
  }
  setAttribute(k, v) { this.attributes.set(k, String(v)) }
  getAttribute(k) { return this.attributes.get(k) ?? null }
  hasAttribute(k) { return this.attributes.has(k) }
  removeAttribute(k) { this.attributes.delete(k) }
  appendChild(node) { this.childNodes.push(node); this.children.push(node); node.parentElement = this; this.lastElementChild = node; return node }
  matches(selector) { return selector === '[data-chat-flow]' && this.attributes.has('data-chat-flow') }
  querySelector(selector) {
    if (selector === '[data-streaming], [data-shimmer]' || selector === '[data-streaming]') return this.live ? this : null
    return null
  }
  querySelectorAll() { return [] }
  closest(selector) {
    if (selector === '[data-conversation-scroll]') return this.scroller ?? null
    if (selector === '[data-chat-following-tail]') return this.following ?? null
    if (selector === '[data-chat-flow]') return this.matches(selector) ? this : null
    return null
  }
  contains(node) { return node === this || node?.parentElement === this }
  getBoundingClientRect() { return { top: 0, left: 0, width: 700, height: this.scrollHeight ?? 0, bottom: this.scrollHeight ?? 0, right: 700, x: 0, y: 0 } }
  remove() { this.isConnected = false }
}
class FakeText extends FakeElement {
  constructor(data) { super('#text'); this.data = data; this.nodeType = 3 }
}
const body = new FakeElement('body')
const document = {
  body,
  documentElement: new FakeElement('html'),
  head: new FakeElement('head'),
  fonts: { addEventListener() {}, removeEventListener() {} },
  addEventListener() {},
  removeEventListener() {},
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  createElement: (tag) => new FakeElement(tag),
  createTextNode: (data) => new FakeText(data),
  createRange: () => ({ selectNodeContents() {}, getClientRects: () => [] }),
  createTreeWalker: () => ({ nextNode: () => null }),
  getSelection: () => null,
  timeline: { currentTime: 0 },
}

const frames = new Map()
let nextFrame = 0
const now = { value: 0 }
const raf = (callback) => {
  nextFrame += 1
  frames.set(nextFrame, callback)
  return nextFrame
}
const caf = (id) => { frames.delete(id) }
const drawFrame = () => {
  now.value += 16.7
  const batch = [...frames.values()]
  frames.clear()
  for (const callback of batch) callback(now.value)
}

globalThis.window = globalThis
globalThis.document = document
globalThis.ResizeObserver = ResizeObserver
globalThis.MutationObserver = MutationObserver
globalThis.requestAnimationFrame = raf
globalThis.cancelAnimationFrame = caf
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
globalThis.DOMRect = { fromRect: (rect) => rect }
globalThis.getComputedStyle = () => ({ color: 'rgb(200,200,200)', position: 'relative', getPropertyValue: () => '', setProperty() {} })
Object.defineProperty(globalThis, 'performance', { value: { now: () => now.value }, configurable: true })
globalThis.__DSH_CHAT_SMOOTH_PREFS__ = {
  prefs: () => ({ chatFollow: true, chatAnimations: true }),
  subscribe: () => () => {},
  reduced: () => false,
}
globalThis.CSS = { highlights: new Map() }
globalThis.Highlight = class {}
globalThis.StaticRange = class {}
globalThis.NodeFilter = { SHOW_TEXT: 4 }
globalThis.localStorage = { getItem: () => null, setItem() {} }
globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
globalThis.ResizeObserver = ResizeObserver
globalThis.MutationObserver = MutationObserver
globalThis.requestAnimationFrame = raf
globalThis.cancelAnimationFrame = caf
globalThis.addEventListener = () => {}
globalThis.removeEventListener = () => {}

let factory = null
globalThis.window.__ModuleLoader__ = { load: (spec) => { factory = spec.factory } }
const requireStub = () => ({ createElement: () => null, useState: (v) => [v, () => {}], useEffect() {}, useLayoutEffect() {}, useRef: (v) => ({ current: v }) })
const expose = artifact.replace(
  "    return {\n      inject: ['slots'],",
  "    globalThis.__STREAM_SLIDE__ = { createStreamSlide: __DSH_CHAT_SMOOTH_VENDOR__.createStreamSlide };\n    return {\n      inject: ['slots'],",
)
if (!expose.includes('__STREAM_SLIDE__')) throw new Error('check-stream-slide: artifact shape changed')
new Function('window', 'document', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame', 'ResizeObserver', 'MutationObserver', 'Element', 'HTMLElement', 'Text', 'Node', 'ShadowRoot', 'CSSAnimation', 'WheelEvent', 'KeyboardEvent', 'PointerEvent', 'DOMRect', 'getComputedStyle', 'localStorage', 'matchMedia', expose)(
  globalThis.window, document, globalThis.performance, raf, caf, ResizeObserver, MutationObserver, FakeElement, FakeElement, FakeText, globalThis.Node, globalThis.ShadowRoot, globalThis.CSSAnimation, globalThis.WheelEvent, globalThis.KeyboardEvent, globalThis.PointerEvent, globalThis.DOMRect, globalThis.getComputedStyle, globalThis.localStorage, globalThis.matchMedia,
)
factory(requireStub)
if (globalThis.__STREAM_SLIDE__ === undefined) throw new Error('check-stream-slide: vendor did not expose createStreamSlide')

let failures = 0
const check = (label, ok, detail = '') => {
  console.log((ok ? 'ok   ' : 'FAIL ') + label + (detail === '' ? '' : ' :: ' + detail))
  if (!ok) failures += 1
}
const scroller = new FakeElement('div')
Object.assign(scroller, { scrollHeight: 1231, clientHeight: 420 })
let scrollWrites = 0
let scrollValue = 511
Object.defineProperty(scroller, 'scrollTop', {
  get: () => scrollValue,
  set: (value) => { scrollWrites += 1; scrollValue = Math.max(0, Math.min(scroller.scrollHeight - scroller.clientHeight, value)) },
})
const flow = new FakeElement('div')
flow.setAttribute('data-chat-flow', '')
flow.scroller = scroller
flow.following = new FakeElement('div')
let animateCalls = 0
flow.animate = () => { animateCalls += 1; return { cancel() {} } }
const answer = new FakeElement('div')
answer.live = true
flow.appendChild(answer)
document.querySelector = (selector) => (selector === '[data-chat-flow]' ? flow : null)
let observer = null
const slide = globalThis.__STREAM_SLIDE__.createStreamSlide({ foldBusy: () => false, submissionHeld: () => false, readerAway: () => false })
slide.holdCheck()
slide.sync()
observer = resizeObservers.at(-1)
const report = (height, top) => {
  scroller.scrollHeight = height
  scroller.scrollTop = top
  observer.callback([{ target: flow, borderBoxSize: [{ blockSize: height }], contentRect: { height } }])
}
report(1231, 811) // baseline: armed
scrollWrites = 0
check('no glide is created by the baseline report', frames.size === 0 && scrollWrites === 0)
report(1254, 834) // the host has just pinned the new floor
check('a growth holds scrollTop below the host pin', scrollValue === 814 && scrollWrites === 2, 'scrollTop=' + scrollValue + ' writes=' + scrollWrites)
check('the glide schedules one animation frame', frames.size === 1, frames.size + ' pending')
check('the flow column is never transformed', animateCalls === 0 && flow.style.transform === undefined)
drawFrame()
check('the first frame eases scrollTop toward the end', scrollValue > 814 && scrollValue < 834, 'scrollTop=' + scrollValue)
for (let i = 0; i < 20 && frames.size > 0; i += 1) drawFrame()
check('the glide lands at the new floor', scrollValue === scroller.scrollHeight - scroller.clientHeight, 'scrollTop=' + scrollValue)
check('no frame is left scheduled', frames.size === 0)
slide.release()
console.log(failures === 0 ? 'stream slide checks passed' : failures + ' stream slide check(s) failed')
process.exit(failures === 0 ? 0 : 1)
