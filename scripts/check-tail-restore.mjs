/**
 * Tail restore must wait for the host's scroll or its backstop timer, not hold
 * an animation-frame loop open while it waits. The built artifact is loaded
 * against a minimal DOM; requestAnimationFrame callbacks are driven by hand.
 */
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const artifact = await readFile(resolve(here, '..', 'client.js'), 'utf8')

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
  }
  get childElementCount() { return this.childNodes.length }
  appendChild(node) { this.childNodes.push(node); node.parentElement = this; return node }
  replaceChildren(...nodes) { this.childNodes = []; for (const node of nodes) this.appendChild(node) }
  setAttribute(k, v) { this.attributes.set(k, String(v)) }
  getAttribute(k) { return this.attributes.get(k) ?? null }
  hasAttribute(k) { return this.attributes.has(k) }
  removeAttribute(k) { this.attributes.delete(k) }
  addEventListener(type, fn) {
    const list = this.listeners.get(type) ?? []
    list.push(fn)
    this.listeners.set(type, list)
  }
  removeEventListener(type, fn) {
    const list = this.listeners.get(type)
    if (list === undefined) return
    const at = list.indexOf(fn)
    if (at >= 0) list.splice(at, 1)
  }
  dispatch(type) { for (const fn of [...(this.listeners.get(type) ?? [])]) fn() }
  matches(selector) { return selector === '[data-chat-flow]' && this.attributes.has('data-chat-flow') }
  closest(selector) { return selector === '[data-chat-flow]' && this.matches(selector) ? this : null }
  contains() { return false }
  querySelector() { return null }
  querySelectorAll() { return [] }
  remove() { this.isConnected = false }
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100 } }
}

const document = {
  body: new FakeElement('body'),
  head: new FakeElement('head'),
  documentElement: new FakeElement('html'),
  fonts: { addEventListener() {}, removeEventListener() {} },
  addEventListener() {},
  removeEventListener() {},
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  createElement: (tag) => new FakeElement(tag),
  createTextNode: () => new FakeElement('#text'),
  createRange: () => ({ selectNodeContents() {}, getClientRects: () => [] }),
  createTreeWalker: () => ({ nextNode: () => null }),
  getSelection: () => null,
  timeline: { currentTime: 0 },
}

const observations = []
class Observer {
  constructor(callback) { observations.push(callback) }
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() { return [] }
}

const frames = new Map()
let nextFrame = 0
const raf = (callback) => {
  nextFrame += 1
  frames.set(nextFrame, callback)
  return nextFrame
}
const caf = (id) => { frames.delete(id) }
const drawFrame = (now) => {
  const batch = [...frames.values()]
  frames.clear()
  for (const callback of batch) callback(now)
}

globalThis.window = globalThis
globalThis.document = document
globalThis.localStorage = { getItem: () => null, setItem() {} }
globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
globalThis.requestAnimationFrame = raf
globalThis.cancelAnimationFrame = caf
globalThis.ResizeObserver = Observer
globalThis.MutationObserver = Observer
globalThis.CSS = { highlights: new Map() }
globalThis.Highlight = class { constructor() { this.size = 0 } add() { this.size += 1 } clear() { this.size = 0 } }
globalThis.StaticRange = class { constructor(init) { Object.assign(this, init) } }
globalThis.Element = FakeElement
globalThis.HTMLElement = FakeElement
globalThis.HTMLTextAreaElement = class {}
globalThis.HTMLInputElement = class {}
globalThis.HTMLBRElement = class {}
globalThis.Text = class {}
globalThis.Node = class {}
globalThis.ShadowRoot = class {}
globalThis.CSSAnimation = class {}
globalThis.WheelEvent = class {}
globalThis.KeyboardEvent = class {}
globalThis.PointerEvent = class {}
globalThis.DOMRect = { fromRect: (rect) => rect }
globalThis.getComputedStyle = () => ({ overflowY: 'visible', color: 'rgb(200, 200, 200)', getPropertyValue: () => '', setProperty() {} })

let factory = null
globalThis.window.__ModuleLoader__ = { load: (spec) => { factory = spec.factory } }
const requireStub = (name) => {
  if (name === 'react') return { createElement: () => null, useState: (v) => [v, () => {}], useEffect() {}, useLayoutEffect() {}, useRef: (v) => ({ current: v }) }
  throw new Error('check-tail-restore: unexpected require ' + name)
}

const expose = artifact.replace(
  "    return {\n      inject: ['slots'],",
  "    globalThis.__TAIL__ = { createTailRestore };\n    return {\n      inject: ['slots'],",
)
if (!expose.includes('__TAIL__')) throw new Error('check-tail-restore: the artifact shape changed')
new Function('window', 'document', 'localStorage', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'ResizeObserver', 'MutationObserver', 'CSS', 'Highlight', 'StaticRange', 'Element', 'HTMLElement', 'HTMLTextAreaElement', 'HTMLInputElement', 'HTMLBRElement', 'Text', 'Node', 'ShadowRoot', 'CSSAnimation', 'WheelEvent', 'KeyboardEvent', 'PointerEvent', 'DOMRect', 'getComputedStyle', expose)(
  globalThis.window, document, globalThis.localStorage, globalThis.matchMedia, raf, caf, globalThis.ResizeObserver, globalThis.MutationObserver, globalThis.CSS, globalThis.Highlight, globalThis.StaticRange, globalThis.Element, globalThis.HTMLElement, globalThis.HTMLTextAreaElement, globalThis.HTMLInputElement, globalThis.HTMLBRElement, globalThis.Text, globalThis.Node, globalThis.ShadowRoot, globalThis.CSSAnimation, globalThis.WheelEvent, globalThis.KeyboardEvent, globalThis.PointerEvent, globalThis.DOMRect, globalThis.getComputedStyle,
)
factory(requireStub)

let failures = 0
const check = (label, ok, detail = '') => {
  console.log((ok ? 'ok   ' : 'FAIL ') + label + (detail === '' ? '' : ' :: ' + detail))
  if (!ok) failures += 1
}

const flow = new FakeElement('div')
flow.setAttribute('data-chat-flow', '')
flow.setAttribute('data-conversation-session', 'session-tail')
const oldScrollport = new FakeElement('div')
oldScrollport.scrollHeight = 1000
oldScrollport.clientHeight = 500
oldScrollport.scrollTop = 500
const newScrollport = new FakeElement('div')
newScrollport.scrollHeight = 2000
newScrollport.clientHeight = 500
let active = oldScrollport
document.querySelector = (selector) => {
  if (selector === '[data-conversation-scroll]') return active
  if (selector === '[data-chat-flow]') return flow
  return null
}

function mountIsolatedPair(initialScrollTop) {
  const flowEl = new FakeElement('div'); flowEl.setAttribute('data-chat-flow', ''); flowEl.setAttribute('data-conversation-session', 'session-tail')
  const oldEl = new FakeElement('div'); oldEl.scrollHeight = 1000; oldEl.clientHeight = 500; oldEl.scrollTop = initialScrollTop
  const newEl = new FakeElement('div'); newEl.scrollHeight = 2000; newEl.clientHeight = 500
  let curScroll = oldEl
  let curFlow = flowEl
  document.querySelector = (selector) => {
    if (selector === '[data-conversation-scroll]') return curScroll
    if (selector === '[data-chat-flow]') return curFlow
    return null
  }
  return { oldEl, newEl, setNext(next) { curScroll = next }, swapFlow(nextF) { curFlow = nextF } }
}

// Scenario 1: host writes its own restore on the new container, then our tail restore lands.
{
  const s = mountIsolatedPair(500)
  const stop = globalThis.__TAIL__.createTailRestore()
  s.setNext(s.newEl)
  s.oldEl.isConnected = false
  observations.at(-1)([{ type: 'childList', target: document.body, addedNodes: [s.newEl], removedNodes: [s.oldEl] }])
  check('a swapped tail starts one check frame', frames.size === 1, frames.size + ' pending')
  for (let frame = 0; frame < 3; frame += 1) drawFrame(performance.now())
  check('stable height waits without animation-frame polling', frames.size === 0 && s.newEl.scrollTop === 0, frames.size + ' pending, scrollTop=' + s.newEl.scrollTop)
  s.newEl.dispatch('scroll')
  check('the host scroll wakes one check frame', frames.size === 1 && s.newEl.scrollTop === 0, frames.size + ' pending, scrollTop=' + s.newEl.scrollTop)
  drawFrame(performance.now())
  drawFrame(performance.now())
  drawFrame(performance.now())
  check('the host-written container is put back at its tail even with old container disconnected', s.newEl.scrollTop === 1500, 'scrollTop=' + s.newEl.scrollTop)
  const names = (s.newEl.listeners.get('scroll') ?? []).map((fn) => fn.name)
  check('the settle listener is removed after the write (only the passive tracker remains)', names.length === 1 && names[0] === 'onSeenScroll', names.join(','))
  stop()
  check('teardown removes the passive tracker listener too', (s.newEl.listeners.get('scroll') ?? []).length === 0)
}

// Scenario 2: reader had been at tail, then scrolled up before the old container disconnected -> no pull-down.
{
  const s = mountIsolatedPair(500)
  const stop = globalThis.__TAIL__.createTailRestore()
  s.oldEl.scrollTop = 120
  s.oldEl.dispatch('scroll')
  s.setNext(s.newEl)
  s.oldEl.isConnected = false
  observations.at(-1)([{ type: 'childList', target: document.body, addedNodes: [s.newEl], removedNodes: [s.oldEl] }])
  s.newEl.scrollTop = 40
  s.newEl.dispatch('scroll')
  for (let f = 0; f < 8; f += 1) drawFrame(performance.now())
  check('a reader away from tail before a real swap is not yanked to the tail', s.newEl.scrollTop === 40, 'nextEl.scrollTop=' + s.newEl.scrollTop)
  stop()
}

// Scenario 3: pending restore cancelled on teardown leaves no frame or listener.
{
  const s = mountIsolatedPair(500)
  const stop = globalThis.__TAIL__.createTailRestore()
  s.setNext(s.newEl)
  observations.at(-1)([{ type: 'childList', target: document.body, addedNodes: [s.newEl], removedNodes: [s.oldEl] }])
  check('a pending restore queues its first frame', frames.size === 1, frames.size + ' pending')
  stop()
  check('teardown cancels a pending restore frame and listeners', frames.size === 0 && (s.newEl.listeners.get('scroll') ?? []).length === 0, frames.size + ' pending')
}

console.log(failures === 0 ? 'tail restore checks passed' : failures + ' tail restore check(s) failed')
process.exit(failures === 0 ? 0 : 1)
