/**
 * Smoke-run the built client artifact against a minimal DOM stub.
 *
 * A parse check only proves the fragments concatenate. This runs the factory and
 * `apply`, which executes every top-level initializer and the install path, so a
 * name that is never declared surfaces as a ReferenceError instead of as a
 * motion that silently does nothing in the page.
 */
import { readFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const artifact = await readFile(resolve(here, '..', 'client.js'), 'utf8')

/** A node stub: enough surface for the install path, and every write recorded. */
function makeNode(name) {
  const node = {
    nodeName: name,
    children: [],
    childNodes: [],
    attributes: new Map(),
    style: new Proxy({}, {
      get: (target, key) => (key === 'setProperty' ? (k, v) => { target[k] = v } : target[key]),
      set: (target, key, value) => { target[key] = value; return true },
    }),
    classList: { add() {}, remove() {}, contains: () => false },
    dataset: {},
    isConnected: true,
    firstChild: null,
    firstElementChild: null,
    parentElement: null,
    scrollTop: 0,
    scrollHeight: 0,
    clientHeight: 0,
    clientWidth: 0,
    clientLeft: 0,
    clientTop: 0,
    scrollLeft: 0,
    innerHTML: '',
    textContent: name === '#text' ? 'text' : '',
    setAttribute(key, value) { this.attributes.set(key, String(value)) },
    getAttribute(key) { return this.attributes.has(key) ? this.attributes.get(key) : null },
    removeAttribute(key) { this.attributes.delete(key) },
    hasAttribute(key) { return this.attributes.has(key) },
    appendChild(child) { this.children.push(child); child.parentElement = this; return child },
    append(...nodes) { for (const node of nodes) this.appendChild(node) },
    replaceChildren(...nodes) { this.children = []; for (const node of nodes) this.appendChild(node) },
    remove() { this.isConnected = false },
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() { return true },
    getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100, x: 0, y: 0 } },
    getClientRects() { return [] },
    querySelector() { return null },
    querySelectorAll() { return [] },
    closest() { return null },
    matches() { return false },
    contains() { return false },
    scrollTo() {},
    cloneNode() { return makeNode(name) },
    getRootNode() { return globalThis.document },
    getAnimations() { return [] },
    animate() { return { cancel() {}, onfinish: null, currentTime: 0, startTime: 0 } },
    attachShadow() { return makeNode('shadow-root') },
    focus() {},
    get textContentValue() { return this.textContent },
    set textContentValue(value) { this.textContent = value },
  }
  return node
}

const body = makeNode('body')
const head = makeNode('head')
const documentElement = makeNode('html')

globalThis.document = {
  body,
  head,
  documentElement,
  activeElement: body,
  fonts: { addEventListener() {}, removeEventListener() {}, ready: Promise.resolve() },
  addEventListener() {},
  removeEventListener() {},
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  createElement: (name) => makeNode(name),
  createTextNode: (text) => { const node = makeNode('#text'); node.textContent = text; return node },
  createRange: () => ({ selectNodeContents() {}, setStart() {}, setEnd() {}, getClientRects: () => [], getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 0 }) }),
  createTreeWalker: () => ({ nextNode: () => null }),
  getSelection: () => ({ isCollapsed: true, rangeCount: 0, getRangeAt: () => null }),
  timeline: { currentTime: 0 },
}

globalThis.window = globalThis
// In a browser these live on `window`, which is this same object here.
globalThis.addEventListener = () => {}
globalThis.removeEventListener = () => {}
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
globalThis.requestAnimationFrame = () => 1
globalThis.cancelAnimationFrame = () => {}
globalThis.performance = globalThis.performance ?? { now: () => 0 }
globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
globalThis.MutationObserver = class { observe() {} disconnect() {} takeRecords() { return [] } }
globalThis.CSS = { highlights: new Map() }
globalThis.Highlight = class { constructor() { this.size = 0 } add() { this.size += 1 } clear() { this.size = 0 } }
globalThis.StaticRange = class { constructor(init) { Object.assign(this, init) } }
globalThis.Element = class {}
globalThis.HTMLElement = class {}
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
globalThis.queueMicrotask = queueMicrotask
globalThis.inert = undefined

let factory = null
globalThis.window.__ModuleLoader__ = {
  load(spec) {
    if (spec.id !== 'dsh-chat-smooth') throw new Error('smoke: unexpected module id ' + spec.id)
    factory = spec.factory
  },
}

new Function('window', 'document', 'localStorage', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'ResizeObserver', 'MutationObserver', 'CSS', 'Highlight', 'StaticRange', 'Element', 'HTMLElement', 'HTMLTextAreaElement', 'HTMLInputElement', 'HTMLBRElement', 'Text', 'Node', 'ShadowRoot', 'CSSAnimation', 'WheelEvent', 'KeyboardEvent', 'PointerEvent', 'DOMRect', artifact)(
  globalThis.window, globalThis.document, globalThis.localStorage, globalThis.matchMedia, globalThis.requestAnimationFrame, globalThis.cancelAnimationFrame, globalThis.ResizeObserver, globalThis.MutationObserver, globalThis.CSS, globalThis.Highlight, globalThis.StaticRange, globalThis.Element, globalThis.HTMLElement, globalThis.HTMLTextAreaElement, globalThis.HTMLInputElement, globalThis.HTMLBRElement, globalThis.Text, globalThis.Node, globalThis.ShadowRoot, globalThis.CSSAnimation, globalThis.WheelEvent, globalThis.KeyboardEvent, globalThis.PointerEvent, globalThis.DOMRect,
)

if (factory === null) throw new Error('smoke: the artifact registered no factory')

const requireStub = (name) => {
  if (name === 'react') {
    return {
      createElement: (type, props, ...children) => ({ type, props, children }),
      useState: (value) => [value, () => {}],
      useEffect: () => {},
      useRef: () => ({ current: null }),
      useLayoutEffect: () => {},
    }
  }
  throw new Error('smoke: unexpected require ' + name)
}

const mod = factory(requireStub)
if (mod.inject === undefined || !Array.isArray(mod.inject)) throw new Error('smoke: the module declares no inject list')

const disposers = []
let settingsSection = null
const ctx = {
  locale: { getLocale: () => ({ active: 'zh' }) },
  slots: {
    inject: (key, install) => {
      install()
      disposers.push(() => {})
    },
    register: (options, component) => {
      if (options?.name === 'settings.section' && options.id === 'dsh-chat-smooth') settingsSection = component
      return () => {}
    },
  },
  effect: (fn) => { disposers.push(fn) },
  on: () => {},
}

const teardown = mod.apply(ctx)
console.log('smoke ok: apply ran')
console.log('api keys: ' + Object.keys(globalThis.__DSH_CHAT_SMOOTH__ ?? {}).join(','))
console.log('motions: ' + (globalThis.__DSH_CHAT_SMOOTH__?.motions() ?? []).join(','))

if (settingsSection === null || typeof settingsSection !== 'function') throw new Error('smoke: no settings section registered')
console.log('smoke ok: settings section registered')

if (typeof teardown === 'function') {
  teardown()
  console.log('smoke ok: teardown ran')
} else {
  console.log('smoke note: apply returned no teardown')
}
