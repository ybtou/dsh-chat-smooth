/**
 * Long-conversation render saving and session-list throttle checks (DSH 0.3.0-rc.2 shape).
 * The built client artifact is loaded against a minimal DOM; real timers drive
 * the idle scheduler and the one-second gate flush.
 */
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const artifact = await readFile(resolve(here, '..', 'client.js'), 'utf8')

function makeNode(name) {
  return {
    nodeName: name, children: [], attributes: new Map(),
    style: { setProperty(k, v) { this[k] = v }, removeProperty(k) { delete this[k] } },
    isConnected: true, parentElement: null,
    setAttribute(k, v) { this.attributes.set(k, String(v)) },
    getAttribute(k) { return this.attributes.has(k) ? this.attributes.get(k) : null },
    removeAttribute(k) { this.attributes.delete(k) },
    hasAttribute(k) { return this.attributes.has(k) },
    appendChild(child) { this.children.push(child); child.parentElement = this; return child },
    addEventListener() {}, removeEventListener() {},
    getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100 } },
    querySelector() { return null }, querySelectorAll() { return [] }, closest() { return null }, matches() { return false }, contains() { return false },
  }
}
const body = makeNode('body')
const head = makeNode('head')
const documentElement = makeNode('html')
const document = {
  body, head, documentElement, hidden: false,
  addEventListener() {}, removeEventListener() {},
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  createElement: (name) => makeNode(name), createTextNode: () => makeNode('#text'),
  timeline: { currentTime: 0 },
}
globalThis.window = globalThis
globalThis.document = document
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
globalThis.requestAnimationFrame = () => 1
globalThis.cancelAnimationFrame = () => {}
globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
globalThis.MutationObserver = class { observe() {} disconnect() {} takeRecords() { return [] } }
globalThis.Element = class {}
globalThis.HTMLElement = class {}
globalThis.Text = class {}
globalThis.Node = class {}
globalThis.CSSAnimation = class {}
globalThis.addEventListener = () => {}
globalThis.removeEventListener = () => {}

let factory = null
globalThis.window.__ModuleLoader__ = { load(spec) { factory = spec.factory } }
const requireStub = (name) => {
  if (name === 'react') return { createElement: () => null, useState: (v) => [v, () => {}], useEffect() {}, useLayoutEffect() {}, useRef: (v) => ({ current: v }) }
  throw new Error('check-perf: unexpected require ' + name)
}
const marker = "    return {\n      inject: ['slots'],"
const expose = artifact.replace(marker, "    globalThis.__PERF__ = { createLongChatRender, createSessionListGate, sameSessionListVisible, createIdleScheduler };\n" + marker)
if (!expose.includes('__PERF__')) throw new Error('check-perf: the artifact shape changed')
new Function('window', 'document', 'localStorage', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'ResizeObserver', 'MutationObserver', 'Element', 'HTMLElement', 'Text', 'Node', 'CSSAnimation', expose)(
  globalThis.window, document, globalThis.localStorage, globalThis.matchMedia, globalThis.requestAnimationFrame, globalThis.cancelAnimationFrame, globalThis.ResizeObserver, globalThis.MutationObserver, globalThis.Element, globalThis.HTMLElement, globalThis.Text, globalThis.Node, globalThis.CSSAnimation,
)
factory(requireStub)
const perf = globalThis.__PERF__
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let failures = 0
const check = (label, ok, detail = '') => {
  console.log((ok ? 'ok   ' : 'FAIL ') + label + (detail === '' ? '' : ' :: ' + detail))
  if (!ok) failures += 1
}

function makeColumn(count, height) {
  const col = makeNode('div')
  col.setAttribute('data-chat-flow', '')
  for (let i = 0; i < count; i += 1) {
    const item = makeNode('div')
    item.setAttribute('data-chat-flow-key', 'k' + i)
    item.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height, right: 100, bottom: height })
    col.appendChild(item)
  }
  return col
}

// 1) Short list is left alone; a long list is marked with its measured average.
const short = makeColumn(23, 90)
document.querySelector = (selector) => selector === '[data-chat-flow]' ? short : null
const stopShort = perf.createLongChatRender()
await sleep(550)
check('a short list is not marked', !short.hasAttribute('data-dsh-motion-cv'))
stopShort()
short.isConnected = false

const column = makeColumn(30, 100)
column.children[0].getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 140, right: 100, bottom: 140 })
document.querySelector = (selector) => selector === '[data-chat-flow]' ? column : null
const stopLong = perf.createLongChatRender()
await sleep(550)
check('a long list gets the content-visibility mark', column.hasAttribute('data-dsh-motion-cv'))
check('its placeholder is the measured average', column.style['--dsh-motion-cv-size'] === '101px', String(column.style['--dsh-motion-cv-size']))
stopLong()
check('teardown removes the mark and the measured height', !column.hasAttribute('data-dsh-motion-cv') && column.style['--dsh-motion-cv-size'] === undefined)
column.isConnected = false

// 2) While a turn streams the scan steps aside instead of competing with it.
const streamingColumn = makeColumn(30, 100)
const streamingMark = makeNode('div')
document.querySelector = (selector) => selector === '[data-chat-flow]' ? streamingColumn : (selector.includes('data-streaming') ? streamingMark : null)
const stopStreaming = perf.createLongChatRender()
await sleep(700)
check('scanning waits while a turn is streaming', !streamingColumn.hasAttribute('data-dsh-motion-cv'))
stopStreaming()
streamingColumn.isConnected = false

// 3) rc.2 session-list gate: projection-only updates coalesce, visible ones go at once.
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

console.log(failures === 0 ? 'performance helper checks passed' : failures + ' check(s) failed')
process.exit(failures === 0 ? 0 : 1)
