/**
 * Port of upstream `ebf6786c` (test(chat-follow): tolerate frame-interval jitter in
 * the dense-stream case). Drives the real `createStreamSlide` from the built
 * vendor bundle against a minimal DOM with a hand-driven clock and ResizeObserver,
 * counting whole-column WAAPI animations the way the upstream behaviour spec
 * counts `Element.prototype.animate` calls.
 *
 * The assertions are upstream's post-`ebf6786c` ones: an early glide happens,
 * dense growth holds the animation count steady for a sustained stretch
 * (longestStill >= 8) instead of assuming every frame lands inside the timing
 * threshold, the column rests at its host position while dense, and a pause
 * restores the glide.
 */
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const artifact = await readFile(resolve(here, '..', 'vendor', 'bundle.js'), 'utf8')

class FakeElement {
  constructor(tag) {
    this.tagName = tag
    this.nodeType = 1
    this.childNodes = []
    this.attributes = new Map()
    this.listeners = new Map()
    this.style = { setProperty() {}, removeProperty() {} }
    this.isConnected = true
    this.parentElement = null
    this.scrollHeight = 0
    this.clientHeight = 0
    this.scrollTop = 0
    this.id = ''
    this.textContent = ''
    this.lastElementChild = null
    this.previousElementSibling = null
  }
  appendChild(node) { this.childNodes.push(node); node.parentElement = this; return node }
  setAttribute(k, v) { this.attributes.set(k, String(v)) }
  getAttribute(k) { return this.attributes.get(k) ?? null }
  hasAttribute(k) { return this.attributes.has(k) }
  removeAttribute(k) { this.attributes.delete(k) }
  addEventListener() {}
  removeEventListener() {}
  matches(selector) {
    for (const part of selector.split(',').map((s) => s.trim())) {
      const m = /^\[([^\]=]+)(?:="([^"]*)")?\]$/.exec(part)
      if (m !== null && this.attributes.has(m[1]) && (m[2] === undefined || this.getAttribute(m[1]) === m[2])) return true
    }
    return false
  }
  closest(selector) {
    let el = this
    while (el !== null && el !== undefined) {
      if (typeof el.matches === 'function' && el.matches(selector)) return el
      el = el.parentElement
    }
    return null
  }
  contains(node) { return node === this || this.childNodes.includes(node) }
  querySelector() { return null }
  querySelectorAll() { return [] }
  remove() { this.isConnected = false }
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100 } }
}

const flow = new FakeElement('div')
flow.setAttribute('data-chat-flow', '')
const scroller = new FakeElement('div')
scroller.setAttribute('data-conversation-scroll', '')
scroller.setAttribute('data-chat-following-tail', '')
scroller.scrollHeight = 5000
scroller.clientHeight = 500
scroller.scrollTop = 700
flow.parentElement = scroller
const markerBlock = new FakeElement('section')
markerBlock.querySelector = (selector) => (selector.includes('data-streaming') ? markerBlock : null)
flow.lastElementChild = markerBlock

const document = {
  body: new FakeElement('body'),
  head: new FakeElement('head'),
  documentElement: new FakeElement('html'),
  fonts: { addEventListener() {}, removeEventListener() {} },
  addEventListener() {},
  removeEventListener() {},
  getElementById: () => null,
  querySelector: (selector) => (selector === '[data-chat-flow]' ? flow : selector === '[data-conversation-scroll]' ? scroller : null),
  querySelectorAll: () => [],
  createElement: (tag) => new FakeElement(tag),
  createTextNode: () => new FakeElement('#text'),
  createRange: () => ({ selectNodeContents() {}, getClientRects: () => [] }),
  createTreeWalker: () => ({ nextNode: () => null }),
  getSelection: () => null,
  timeline: { currentTime: 0 },
}

const clock = { now: 1000 }
Object.defineProperty(performance, 'now', { value: () => clock.now, configurable: true })
const advance = (ms) => { clock.now += ms; document.timeline.currentTime = clock.now }

const resizeObservers = []
class ResizeObserverStub {
  constructor(callback) { resizeObservers.push(callback); this.callback = callback }
  observe() {}
  unobserve() {}
  disconnect() {}
}
class MutationObserverStub {
  constructor(callback) { this.callback = callback }
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() { return [] }
}

globalThis.window = globalThis
globalThis.document = document
globalThis.localStorage = { getItem: () => null, setItem() {} }
globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
globalThis.requestAnimationFrame = () => 1
globalThis.cancelAnimationFrame = () => {}
globalThis.ResizeObserver = ResizeObserverStub
globalThis.MutationObserver = MutationObserverStub
globalThis.Element = FakeElement
globalThis.HTMLElement = FakeElement
globalThis.Node = class {}
globalThis.CSS = { highlights: new Map() }
globalThis.getComputedStyle = () => ({ getPropertyValue: () => '', setProperty() {} })
globalThis.__DSH_CHAT_SMOOTH_PREFS__ = { prefs: () => ({ chatAnimations: true, motion: 'full' }), subscribe: () => () => {}, reduced: () => false }

const vendor = new Function(artifact + '; return __DSH_CHAT_SMOOTH_VENDOR__;')()
const created = []
let active = null
flow.animate = function (frames, timing) {
  const animation = {
    frames,
    timing,
    startTime: document.timeline.currentTime,
    duration: timing.duration,
    cancelled: false,
    onfinish: null,
    cancel() { this.cancelled = true },
  }
  created.push(animation)
  active = animation
  return animation
}
const residualShift = () => {
  if (active === null || active.cancelled) return 0
  const elapsed = clock.now - active.startTime
  const linear = active.duration <= 0 ? 1 : elapsed / active.duration
  if (!(linear < 1)) return 0
  return Number(/translateY\((-?[\d.]+)px\)/.exec(active.frames[0].transform)[1])
}

const slide = vendor.createStreamSlide({ foldBusy: () => false, submissionHeld: () => false, readerAway: () => false })
slide.sync()
const resize = resizeObservers.at(-1)
if (typeof resize !== 'function') throw new Error('dense-stream check: observeSize made no ResizeObserver')
const grow = (height) => resize([{ target: flow, borderBoxSize: [{ blockSize: height }], contentRect: { height } }])

// Baseline, then one small growth to settle the pace (upstream waits 280ms).
grow(700)
advance(16.67)
scroller.scrollTop += 4
grow(704)
advance(280)
// The settle growth is not part of the counted run: upstream wraps animate after it.
created.length = 0
active = null

// 24 dense frames: the host pins the end every frame while the body grows 12px.
const counts = []
for (let frameIndex = 1; frameIndex <= 24; frameIndex += 1) {
  advance(16.67)
  scroller.scrollTop += 12
  grow(700 + frameIndex * 12)
  counts.push(created.length)
}
const denseShift = residualShift()
const beforePause = created.length

// A 400ms pause, then one more growth: the glide comes back.
advance(400)
scroller.scrollTop += 12
grow(700 + 25 * 12)
advance(16.67)
const afterPause = created.length
const resumedShift = residualShift()

const firstGlide = counts.findIndex((count) => count > 0)
const made = Math.max(...counts)
let longestStill = 1
let still = 1
for (let index = 1; index < counts.length; index += 1) {
  still = counts[index] === counts[index - 1] ? still + 1 : 1
  longestStill = Math.max(longestStill, still)
}
let failures = 0
const check = (label, ok, detail = '') => {
  console.log((ok ? 'ok   ' : 'FAIL ') + label + (detail === '' ? '' : ' :: ' + detail))
  if (!ok) failures += 1
}
check('an early growth glides before denseness takes hold', firstGlide >= 0 && firstGlide <= 3, JSON.stringify(counts))
check('dense growth holds its animation count steady for a sustained stretch', made > 0 && longestStill >= 8, `created=${made} longestStill=${longestStill} counts=${JSON.stringify(counts)}`)
check('the column rests at its host position while dense', Math.abs(denseShift) <= 0.5, denseShift + 'px')
check('a pause restores the glide', afterPause > beforePause && resumedShift > 4, `${beforePause} -> ${afterPause} animations, ${resumedShift}px`)
slide.release()
console.log(failures === 0 ? 'dense stream checks passed' : failures + ' dense stream check(s) failed')
process.exit(failures === 0 ? 0 : 1)
