import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Reload checks for the preference store the settings page writes through.
 *
 * A switch is only real if turning it off survives a reload and actually stops
 * the feature. Every case installs the built client, changes one preference
 * through the same `api.set` the settings page calls, tears down, reinstalls,
 * and reads both the stored value and the live motion/extra ledger.
 */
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
      useState: (initial) => {
        const i = hookIndex++
        if (!(i in hookStates)) hookStates[i] = typeof initial === 'function' ? initial() : initial
        return [hookStates[i], (next) => { hookStates[i] = typeof next === 'function' ? next(hookStates[i]) : next }]
      },
      useEffect: () => {},
      useRef: () => ({ current: null }),
      useLayoutEffect: () => {},
    }
  }
  throw new Error('smoke: unexpected require ' + name)
}

/** A localStorage the probe owns, so each case can inspect the exact stored answer. */
const store = new Map()
globalThis.localStorage = {
  getItem: (k) => store.has(k) ? store.get(k) : null,
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
}
let mediaMatches = false
globalThis.matchMedia = () => ({ matches: mediaMatches, addEventListener() {}, removeEventListener() {} })
let hookStates = []
let hookIndex = 0
let capturedSection = null
const ctx = {
  locale: { getLocale: () => ({ active: 'zh' }) },
  slots: {
    inject: (k, fn) => { fn() },
    register: (options, component) => {
      if (options?.name === 'settings.section' && options.id === 'dsh-chat-smooth') capturedSection = component
      return () => {}
    },
  },
  effect: () => {},
  on: () => {},
}
let failures = 0
const check = (label, ok, detail = '') => {
  console.log((ok ? 'ok   ' : 'FAIL ') + label + (detail === '' ? '' : ' :: ' + detail))
  if (!ok) failures += 1
}

/** Install the artifact fresh, the way a reloaded page would. */
function load() {
  let factory = null
  globalThis.window.__ModuleLoader__ = { load(spec) { factory = spec.factory } }
  new Function('window', 'document', 'localStorage', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'ResizeObserver', 'MutationObserver', 'CSS', 'Highlight', 'StaticRange', 'Element', 'HTMLElement', 'HTMLTextAreaElement', 'HTMLInputElement', 'HTMLBRElement', 'Text', 'Node', 'ShadowRoot', 'CSSAnimation', 'WheelEvent', 'KeyboardEvent', 'PointerEvent', 'DOMRect', artifact)(
    globalThis.window, globalThis.document, globalThis.localStorage, globalThis.matchMedia, globalThis.requestAnimationFrame, globalThis.cancelAnimationFrame, globalThis.ResizeObserver, globalThis.MutationObserver, globalThis.CSS, globalThis.Highlight, globalThis.StaticRange, globalThis.Element, globalThis.HTMLElement, globalThis.HTMLTextAreaElement, globalThis.HTMLInputElement, globalThis.HTMLBRElement, globalThis.Text, globalThis.Node, globalThis.ShadowRoot, globalThis.CSSAnimation, globalThis.WheelEvent, globalThis.KeyboardEvent, globalThis.PointerEvent, globalThis.DOMRect)
  const mod = factory(requireStub)
  const teardown = mod.apply(ctx)
  return { api: globalThis.__DSH_CHAT_SMOOTH__, teardown }
}
/** Install, apply a patch, tear down, reinstall, and report the reloaded state. */
function reloadAfter(patch) {
  const first = load()
  if (Object.keys(patch).length > 0) first.api.set(patch)
  const stored = globalThis.localStorage.getItem('dsh-chat-smooth:prefs')
  first.teardown()
  const second = load()
  const result = {
    stored,
    prefs: second.api.prefs(),
    motions: second.api.motions(),
    extras: second.api.extras(),
    motionAttr: document.body.getAttribute('data-dsh-motion'),
    renderPerfAttr: document.body.getAttribute('data-dsh-motion-render-perf'),
  }
  second.teardown()
  return result
}

const MOTION_OF = {
  smoothFollow: 'smoothFollow', charFade: 'charFade', statusSweep: 'statusSweep',
  caretFollow: 'caretFollow', rowFade: 'rowFade',
}
const EXTRA_OF = {
  longChatRender: 'longChatRender', sessionListGate: 'sessionListGate',
}

// 1) every motion switch: off survives the reload and stops that motion
for (const [key, motion] of Object.entries(MOTION_OF)) {
  const r = reloadAfter({ [key]: false })
  check(key + ' = false persists', r.prefs[key] === false, JSON.stringify(r.prefs))
  check(key + ' = false stops its motion after reload', !r.motions.includes(motion), r.motions.join(','))
  // turn it back on and confirm it runs again after another reload
  const on = reloadAfter({ [key]: true })
  check(key + ' = true restores its motion after reload', on.motions.includes(motion), on.motions.join(','))
}

// 2) message entrance is a two-way value, not a boolean; both survive reload
for (const mode of ['grow', 'fly']) {
  const r = reloadAfter({ messageEnter: mode })
  check('messageEnter = ' + mode + ' persists', r.prefs.messageEnter === mode, r.prefs.messageEnter)
}

// 3) the two performance switches and their experiment gates
for (const key of ['longChatRender', 'sessionListGate']) {
  const r = reloadAfter({ [key]: false })
  check(key + ' = false persists', r.prefs[key] === false, JSON.stringify(r.prefs))
  check(key + ' = false stops its helper after reload', !r.extras.includes(EXTRA_OF[key]), r.extras.join(','))
  const on = reloadAfter({ [key]: true })
  check(key + ' = true restores its helper after reload', on.extras.includes(EXTRA_OF[key]), on.extras.join(','))
}
// The experiment gate must hold even when the feature switch stays on.
const gatedRender = reloadAfter({ testRenderPerf: false, longChatRender: true })
check('testRenderPerf = false disables long-chat despite its switch being on', !gatedRender.extras.includes('longChatRender'), gatedRender.extras.join(','))
check('testRenderPerf = false removes the render-perf body mark after reload', gatedRender.renderPerfAttr === null, String(gatedRender.renderPerfAttr))
const gatedSession = reloadAfter({ testPerfBoost: false, sessionListGate: true })
check('testPerfBoost = false disables the session gate despite its switch being on', !gatedSession.extras.includes('sessionListGate'), gatedSession.extras.join(','))
const ungated = reloadAfter({ testRenderPerf: true, testPerfBoost: true })
check('both experiments on restores the render-perf body mark after reload', ungated.renderPerfAttr === '', String(ungated.renderPerfAttr))

// 3b) the ported experiments each gate their own helper
for (const [key, extra] of [['testLazyMedia', 'lazyMedia'], ['testBackgroundSleep', 'backgroundSleep']]) {
  const r = reloadAfter({ [key]: false })
  check(key + ' = false persists', r.prefs[key] === false, JSON.stringify(r.prefs))
  check(key + ' = false stops its helper after reload', !r.extras.includes(extra), r.extras.join(','))
  const on = reloadAfter({ [key]: true })
  check(key + ' = true restores its helper after reload', on.extras.includes(extra), on.extras.join(','))
}
const fontOff = reloadAfter({ claudeFont: false })
check('claudeFont = false persists', fontOff.prefs.claudeFont === false, JSON.stringify(fontOff.prefs))
check('claudeFont = false stops the font helper after reload', !fontOff.extras.includes('claudeFont'), fontOff.extras.join(','))
const fontOn = reloadAfter({ claudeFont: true })
check('claudeFont = true restores the font helper after reload', fontOn.extras.includes('claudeFont'), fontOn.extras.join(','))
const composerOff = reloadAfter({ antigravityComposer: false })
check('antigravityComposer = false persists', composerOff.prefs.antigravityComposer === false, JSON.stringify(composerOff.prefs))
check('antigravityComposer = false stops the composer skin after reload', !composerOff.extras.includes('antigravityComposer'), composerOff.extras.join(','))
const composerOn = reloadAfter({ antigravityComposer: true })
check('antigravityComposer = true restores the composer skin after reload', composerOn.extras.includes('antigravityComposer'), composerOn.extras.join(','))
const rippleOff = reloadAfter({ rippleBackground: false })
check('rippleBackground = false persists', rippleOff.prefs.rippleBackground === false, JSON.stringify(rippleOff.prefs))
check('rippleBackground = false stops the ripple helper after reload', !rippleOff.extras.includes('rippleBackground'), rippleOff.extras.join(','))
const rippleOn = reloadAfter({ rippleBackground: true })
check('rippleBackground = true restores the ripple helper after reload', rippleOn.extras.includes('rippleBackground'), rippleOn.extras.join(','))
const hoverOff = reloadAfter({ hoverPreviewGuard: false })
check('hoverPreviewGuard = false persists', hoverOff.prefs.hoverPreviewGuard === false, JSON.stringify(hoverOff.prefs))
check('hoverPreviewGuard = false stops the hover guard after reload', !hoverOff.extras.includes('hoverPreviewGuard'), hoverOff.extras.join(','))
const hoverOn = reloadAfter({ hoverPreviewGuard: true })
check('hoverPreviewGuard = true restores the hover guard after reload', hoverOn.extras.includes('hoverPreviewGuard'), hoverOn.extras.join(','))

// 4) the reader's reduced-motion switch survives reload and stops every motion
const reduced = reloadAfter({ reducedMotion: true })
check('reducedMotion = true is persisted', JSON.parse(reduced.stored ?? '{}').reducedMotion === true, reduced.stored ?? 'null')
check('reducedMotion = true survives reload', reduced.prefs.reducedMotion === true, JSON.stringify(reduced.prefs))
check('reducedMotion = true stops every motion after reload', reduced.motions.length === 0, reduced.motions.join(','))
check('reducedMotion = true writes the reduced body mark', reduced.motionAttr === 'reduced', String(reduced.motionAttr))
check('reducedMotion = true leaves the performance helpers running', ['longChatRender', 'sessionListGate', 'lazyMedia', 'backgroundSleep'].every((name) => reduced.extras.includes(name)), reduced.extras.join(','))
const restored = reloadAfter({ reducedMotion: false })
check('reducedMotion = false restores every motion after reload', restored.motions.length === 6, restored.motions.join(','))
check('reducedMotion = false removes the reduced body mark', restored.motionAttr === null, String(restored.motionAttr))

// 5) the system preference is a floor, not a writer of the reader's switch
store.clear()
mediaMatches = true
const systemReduced = reloadAfter({})
check('system reduce-motion stops the motions even with no stored switch', systemReduced.motions.length === 0, systemReduced.motions.join(','))
check('system reduce-motion does not overwrite the stored preference', JSON.parse(systemReduced.stored ?? '{}').reducedMotion === undefined, systemReduced.stored ?? 'null')
check('system reduce-motion writes the reduced body mark', systemReduced.motionAttr === 'reduced', String(systemReduced.motionAttr))
mediaMatches = false

// 6) the settings page drafts changes; only Save writes, then the reader reloads
store.clear()
const live = load()
if (typeof capturedSection !== 'function') throw new Error('no settings section captured')
const findButton = (node, label) => {
  if (node === null || typeof node !== 'object') return null
  if (node.type === 'button' && (node.children || []).includes(label)) return node
  for (const child of node.children || []) {
    const found = findButton(child, label)
    if (found !== null) return found
  }
  return null
}
const findSwitch = (node, key) => {
  if (node === null || typeof node !== 'object') return null
  if (node.type === 'label' && node.props?.key === key) return (node.children || []).find((c) => c && c.type === 'input') || null
  for (const child of node.children || []) {
    const found = findSwitch(child, key)
    if (found !== null) return found
  }
  return null
}
hookStates = []; hookIndex = 0
let view = capturedSection()
const sw = findSwitch(view, 'smoothFollow')
if (sw === null) throw new Error('smoothFollow switch not found in rendered settings')
const saveButton = findButton(view, '保存设置')
if (saveButton === null) throw new Error('Save settings button not found')
check('toggling a switch does not write before Save', localStorage.getItem('dsh-chat-smooth:prefs') === null, localStorage.getItem('dsh-chat-smooth:prefs') ?? 'null')
sw.props.onChange({ target: { checked: false } })
check('draft change still not written before Save', localStorage.getItem('dsh-chat-smooth:prefs') === null, localStorage.getItem('dsh-chat-smooth:prefs') ?? 'null')
check('live preferences unchanged before Save', live.api.prefs().smoothFollow === true, JSON.stringify(live.api.prefs()))
// Re-render keeps React state (draft edit); only the hook cursor restarts each render,
// matching how React calls hooks in the same order on every render.
hookIndex = 0
view = capturedSection()
const saveAgain = findButton(view, '保存设置')
saveAgain.props.onClick()
const written = JSON.parse(localStorage.getItem('dsh-chat-smooth:prefs') ?? '{}')
check('Save writes the draft to localStorage', written.smoothFollow === false, JSON.stringify(written))
check('Save also updates the live preference', live.api.prefs().smoothFollow === false, JSON.stringify(live.api.prefs()))
live.teardown()
console.log(failures === 0 ? 'preference reload checks passed' : failures + ' check(s) failed')
process.exit(failures === 0 ? 0 : 1)
