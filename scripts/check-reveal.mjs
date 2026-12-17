/**
 * Check that the reveal scan's two paths agree: the incremental one a stream
 * takes, and the full rebuild every structural change takes.
 *
 * Speed is worthless if the two paths queue different characters. This feeds the
 * same stream through both and compares the runs each one produced — the same
 * containers, the same offsets, the same order — so a divergence in the index
 * reuse shows up as a mismatch rather than as a subtle visual difference in the
 * page.
 */
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const artifact = await readFile(resolve(here, '..', 'client.js'), 'utf8')

const PIECES = 60
const CHUNK = '流式到达的一段回答正文。'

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
  /** Every child is a new node, the way a markdown table is re-rendered cell by cell. */
  replaceChildren(...nodes) { this.childNodes = []; for (const node of nodes) this.appendChild(node) }
  setAttribute(k, v) { this.attributes.set(k, v) }
  getAttribute(k) { return this.attributes.get(k) ?? null }
  hasAttribute(k) { return this.attributes.has(k) }
  removeAttribute(k) { this.attributes.delete(k) }
  remove() { const at = this.parentElement?.childNodes.indexOf(this) ?? -1; if (at >= 0) this.parentElement.childNodes.splice(at, 1) }
  matches() { return true }
  closest(selector) { return selector === '[data-streaming]' && this.attributes.has('data-streaming') ? this : null }
  querySelector() { return null }
  querySelectorAll() { return [] }
  contains() { return false }
  getBoundingClientRect() { return { left: 0, top: 0, width: 10, height: 10 } }
}

function build() {
  const container = new FakeElement('div')
  container.setAttribute('data-streaming', '')
  for (let index = 0; index < 40; index += 1) container.appendChild(new FakeText('第' + index + '段。'))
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
  throw new Error('check: unexpected require ' + name)
}

const expose = artifact.replace(
  "    return {\n      inject: ['slots'],",
  "    globalThis.__SMOKE__ = { createRevealState, createRevealScanner, createRevealPainter, createRevealHighlights, createRunColorPublisher, noteRevealArrival, revealTargetBacklog, appendRevealSnapshot, streamingContainers, streamingContainerOf };\n    return {\n      inject: ['slots'],",
)
if (!expose.includes('__SMOKE__')) throw new Error('check: the artifact shape changed; the expose hook did not match')

new Function('window', 'document', 'localStorage', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'ResizeObserver', 'MutationObserver', 'CSS', 'Highlight', 'StaticRange', 'Element', 'HTMLElement', 'HTMLTextAreaElement', 'HTMLInputElement', 'HTMLBRElement', 'Text', 'Node', 'ShadowRoot', 'CSSAnimation', 'WheelEvent', 'KeyboardEvent', 'PointerEvent', 'DOMRect', 'NodeFilter', 'getComputedStyle', expose)(
  globalThis.window, document, globalThis.localStorage, globalThis.matchMedia, globalThis.requestAnimationFrame, globalThis.cancelAnimationFrame, globalThis.ResizeObserver, globalThis.MutationObserver, globalThis.CSS, globalThis.Highlight, globalThis.StaticRange, globalThis.Element, globalThis.HTMLElement, globalThis.HTMLTextAreaElement, globalThis.HTMLInputElement, globalThis.HTMLBRElement, globalThis.Text, globalThis.Node, globalThis.ShadowRoot, globalThis.CSSAnimation, globalThis.WheelEvent, globalThis.KeyboardEvent, globalThis.PointerEvent, globalThis.DOMRect, globalThis.NodeFilter, globalThis.getComputedStyle,
)
factory(requireStub)

const api = globalThis.__SMOKE__
if (api === undefined) throw new Error('check: the factory did not expose its scan')

function makeEngine(container) {
  const state = api.createRevealState()
  const registry = new Map()
  const { clearHighlights, showStep, showPending, extendPending, keepLast } = api.createRevealHighlights(registry, globalThis.Highlight)
  const publishRunColor = api.createRunColorPublisher()
  const { paint: paint, cover: cover } = api.createRevealPainter(state, { clearHighlights, showStep, showPending, extendPending, publishRunColor, keepLast })
  const scan = api.createRevealScanner(state, { publishRunColor, paint, cover })
  return { state, scan }
}

/** Every run the engine queued, as comparable text: container offset, length, and the character. */
/** Run the real frame loop by hand until the queue is empty, and say how many frames it took. */
function drainFrames(engineState, paint, cap = 4000) {
  let now = Math.max(1000, engineState.lastFrameAt)
  let used = 0
  while (engineState.pendingRuns.length > 0 && used < cap) {
    now += 16.7
    engineState.lastFrameAt = now - 16.7
    paint(now)
    used += 1
  }
  return used
}

/** Run the real frame loop by hand until the queue is empty, and say how many frames it took. */

/** Every character the engine is holding: the ones waiting and the ones fading. */
function queued(engineState) {
  return engineState.liveRuns.concat(engineState.pendingRuns)
}

/** How many characters a list of runs covers; a run is a stretch inside one text node. */
function charsIn(runs) {
  let total = 0
  for (const run of runs) total += run.length
  return total
}

function runsOf(state, tail) {
  return queued(state).map((run) => ({ start: run.start, length: run.length, text: tail.data.slice(run.start, run.start + run.length) }))
}

// --- the two arms: identical streams, one through each path ---
const a = build()
const engineA = makeEngine(a.container)
engineA.scan(new Set([a.container]))
const queuedA = []
for (let piece = 0; piece < PIECES; piece += 1) {
  a.tail.data += CHUNK
  const record = { type: 'characterData', target: a.tail, addedNodes: [], removedNodes: [] }
  const before = queued(engineA.state).length
  engineA.scan(new Set([a.container]), new Map([[a.container, [record]]]))
  for (let index = before; index < queued(engineA.state).length; index += 1) queuedA.push(queued(engineA.state)[index])
}

const b = build()
const engineB = makeEngine(b.container)
engineB.scan(new Set([b.container]))
const queuedB = []
for (let piece = 0; piece < PIECES; piece += 1) {
  b.tail.data += CHUNK
  const before = queued(engineB.state).length
  engineB.scan(new Set([b.container]))
  for (let index = before; index < queued(engineB.state).length; index += 1) queuedB.push(queued(engineB.state)[index])
}

/**
 * The character a run covers. A run's offset is into the container's joined
 * text, not into the tail node's own, so the container's index is what reads
 * it back.
 */
function charOf(run, snapshot) {
  const entries = snapshot.entries
  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index]
    if (entry.start > run.start) break
    if (run.start + run.length <= entry.start + entry.data.length) {
      return entry.data.slice(run.start - entry.start, run.start - entry.start + run.length)
    }
  }
  return null
}

const snapshotA = engineA.state.textSnapshots.get(a.container)
const snapshotB = engineB.state.textSnapshots.get(b.container)
const keyA = (run) => run.start + ':' + run.length + ':' + charOf(run, snapshotA)
const keyB = (run) => run.start + ':' + run.length + ':' + charOf(run, snapshotB)
const listA = queuedA.map(keyA)
const listB = queuedB.map(keyB)

let failures = 0
const report = (label, ok, detail) => {
  console.log((ok ? 'ok   ' : 'FAIL ') + label + (detail === undefined ? '' : ' :: ' + detail))
  if (!ok) failures += 1
}

report('both paths queued the same number of runs', listA.length === listB.length, 'incremental=' + listA.length + ' full=' + listB.length)
const firstDifference = listA.findIndex((value, index) => value !== listB[index])
report('both paths queued the same runs in the same order', firstDifference === -1, firstDifference === -1 ? '' : 'first difference at run ' + firstDifference + ': ' + listA[firstDifference] + ' vs ' + listB[firstDifference])
report('the answer text is identical', a.tail.data === b.tail.data)
report('the index lengths agree', snapshotA.length === snapshotB.length)

// The text the two paths queued, joined, is the stream minus its whitespace.
const joined = queuedA.map((run) => charOf(run, snapshotA) ?? '').join('')
const expected = CHUNK.repeat(PIECES)
// Whitespace takes no run of its own, so the queued text is the stream with its
// spaces dropped; every other character must be there, in order.
const strip = (text) => text.replace(/\s+/g, '')
report('queued characters are exactly the streamed ones', strip(joined) === strip(expected), 'queued ' + strip(joined).length + ' chars, streamed ' + strip(expected).length)

// An unchanged text is not an append: the index must not be replaced by one.
const snapshot = engineA.state.textSnapshots.get(a.container)
const same = api.appendRevealSnapshot(snapshot, [{ type: 'characterData', target: a.tail, addedNodes: [], removedNodes: [] }])
report('an unchanged text is not read as an append', same === null)

// A rewrite of the tail is not an append either.
const before = a.tail.data
a.tail.data = before.slice(0, before.length - 3) + '改写'
const rewritten = api.appendRevealSnapshot(snapshot, [{ type: 'characterData', target: a.tail, addedNodes: [], removedNodes: [] }])
report('a rewritten tail is not read as an append', rewritten === null)
a.tail.data = before

// A childList record is not an append.
const structural = api.appendRevealSnapshot(snapshot, [{ type: 'childList', target: a.tail, addedNodes: [], removedNodes: [] }])
report('a structural record is not read as an append', structural === null)

// --- a new conversation is history, not a stream ---------------------------
// The page's session id is what tells the engine a conversation was replaced.
// A restored answer mounts whole, so it must never fade in: the reader would see
// the transcript flicker as it comes back.
const streaming = []
document.querySelectorAll = (selector) => (selector === '[data-streaming]' ? streaming.slice() : [])

document.body.attributes.set('data-conversation-session', 'session-a')
const switchRegistry = new Map()
const switchHooks = api.createRevealHighlights(switchRegistry, globalThis.Highlight)
const switchColor = api.createRunColorPublisher()
const switchState = api.createRevealState()
const { paint: switchPaint, cover: switchCover } = api.createRevealPainter(switchState, { clearHighlights: switchHooks.clearHighlights, showStep: switchHooks.showStep, showPending: switchHooks.showPending, extendPending: switchHooks.extendPending, publishRunColor: switchColor, keepLast: switchHooks.keepLast })
const switchScan = api.createRevealScanner(switchState, { publishRunColor: switchColor, paint: switchPaint, cover: switchCover })

// The first conversation has an answer on the page that is still arriving.
const firstAnswer = new FakeElement('div')
firstAnswer.setAttribute('data-streaming', '')
const firstTail = new FakeText('开场白。')
firstAnswer.appendChild(firstTail)
streaming.push(firstAnswer)
switchScan(null)
firstTail.data += '第一段流式内容。'
const beforeFirst = queued(switchState).length
switchScan(new Set([firstAnswer]), new Map([[firstAnswer, [{ type: 'characterData', target: firstTail, addedNodes: [], removedNodes: [] }]]]))
report('a live answer in the first conversation fades', queued(switchState).length > beforeFirst, (queued(switchState).length - beforeFirst) + ' runs')

// Coming back to another session mounts its answer whole.
document.body.attributes.set('data-conversation-session', 'session-b')
const restored = new FakeElement('div')
restored.setAttribute('data-streaming', '')
restored.appendChild(new FakeText('恢复出来的历史回答，整段一次性挂载。'))
streaming.length = 0
streaming.push(restored)
switchScan(null)
report('a restored answer does not fade in', queued(switchState).length === 0, queued(switchState).length + ' runs queued')

// A stream that starts in the new conversation still fades.
const liveTail = new FakeText('新的回答开头。')
restored.appendChild(liveTail)
switchScan(null)
const beforeNew = queued(switchState).length
liveTail.data += '继续写。'
switchScan(new Set([restored]), new Map([[restored, [{ type: 'characterData', target: liveTail, addedNodes: [], removedNodes: [] }]]]))
report('the new conversation still fades its own stream', queued(switchState).length > beforeNew, (queued(switchState).length - beforeNew) + ' runs')

// --- a block mounted whole while the answer streams still fades -------------
// A table and a code fence are mounted as one block, already carrying hundreds
// of characters. That is an arrival, not a restored transcript: the engine met
// the container after it was already streaming, so its opening text has to fade
// like any other new text rather than appear at full strength.
const lateRegistry = new Map()
const lateHooks = api.createRevealHighlights(lateRegistry, globalThis.Highlight)
const lateColor = api.createRunColorPublisher()
const lateState = api.createRevealState()
const { paint: latePaint, cover: lateCover } = api.createRevealPainter(lateState, { clearHighlights: lateHooks.clearHighlights, showStep: lateHooks.showStep, showPending: lateHooks.showPending, extendPending: lateHooks.extendPending, publishRunColor: lateColor, keepLast: lateHooks.keepLast })
const lateScan = api.createRevealScanner(lateState, { publishRunColor: lateColor, paint: latePaint, cover: lateCover })

// The conversation stands; the engine takes its baseline with no container yet.
streaming.length = 0
lateScan(null)

const lateBlock = new FakeElement('div')
lateBlock.setAttribute('data-streaming', '')
const lateText = new FakeText('一段整块挂载的长回答正文。'.repeat(20))
lateBlock.appendChild(lateText)
streaming.push(lateBlock)
lateScan(null)
report('a long streaming block mounted whole fades', queued(lateState).length > 0, queued(lateState).length + ' runs')

// --- one block arrives at one moment, and blocks keep their order -----------
// A batch that carries several blocks spends its stagger between them, never
// between the characters of one block: a step per character would queue the
// whole batch inside one fade and light it in a single instant.
const blockRegistry = new Map()
const blockHooks = api.createRevealHighlights(blockRegistry, globalThis.Highlight)
const blockColor = api.createRunColorPublisher()
const blockState = api.createRevealState()
const { paint: blockPaint, cover: blockCover } = api.createRevealPainter(blockState, { clearHighlights: blockHooks.clearHighlights, showStep: blockHooks.showStep, showPending: blockHooks.showPending, extendPending: blockHooks.extendPending, publishRunColor: blockColor, keepLast: blockHooks.keepLast })
const blockScan = api.createRevealScanner(blockState, { publishRunColor: blockColor, paint: blockPaint, cover: blockCover })

streaming.length = 0
blockScan(null)
const table = new FakeElement('div')
table.setAttribute('data-streaming', '')
for (let index = 0; index < 12; index += 1) table.appendChild(new FakeText('第' + index + '行的一段表格文字。'))
streaming.push(table)
blockScan(null)

// A batch sits in the queue in document order, which is what lets the frame loop
// take the next character in the text and nothing else.
const blockQueued = queued(blockState)
const blockOrdered = blockQueued.every((run, at) => at === 0 || blockQueued[at - 1].start <= run.start)
report('a batch is queued in document order', blockQueued.length > 0 && blockOrdered, charsIn(blockQueued) + ' characters in order')

// The case a reader reported: a short answer arrives a few characters at a time,
// and then the rest appears in one go. The stream's commonest batch appends to
// the one text node it has been appending to all along, so a stagger spent
// between nodes gives that node one moment and the whole rest lights at once.
const shortState = api.createRevealState()
const shortRegistry = new Map()
const shortHooks = api.createRevealHighlights(shortRegistry, globalThis.Highlight)
const shortColor = api.createRunColorPublisher()
const { paint: shortPaint, cover: shortCover } = api.createRevealPainter(shortState, { clearHighlights: shortHooks.clearHighlights, showStep: shortHooks.showStep, showPending: shortHooks.showPending, extendPending: shortHooks.extendPending, publishRunColor: shortColor, keepLast: shortHooks.keepLast })
const shortScan = api.createRevealScanner(shortState, { publishRunColor: shortColor, paint: shortPaint, cover: shortCover })
streaming.length = 0
shortScan(null)
const shortBlock = new FakeElement('div')
shortBlock.setAttribute('data-streaming', '')
const shortTail = new FakeText('开头。')
shortBlock.appendChild(shortTail)
streaming.push(shortBlock)
shortScan(null)
const shortRecord = { type: 'characterData', target: shortTail, addedNodes: [], removedNodes: [] }
const pieces = ['三', '五个', '字符', '接着', '就是一整段回答的正文了']
const pieceSpans = []
let clockAt = 0
for (const piece of pieces) {
  clockAt += 60
  shortState.clock = clockAt
  shortTail.data += piece
  // The runs this scan created, by identity: the painter compacts finished runs
  // out of the live list, so an index taken before the scan no longer names the
  // same place after it.
  const known = new Set(queued(shortState))
  shortScan(new Set([shortBlock]), new Map([[shortBlock, [shortRecord]]]))
  const added = queued(shortState).filter((run) => !known.has(run))
  const born = added.map((run) => run.bornAt)
  const shortSnapshot = shortState.textSnapshots.get(shortBlock)
  pieceSpans.push({
    piece,
    chars: added.length,
    want: Math.min(added.length, 16),
    moments: new Set(born.map((at) => at.toFixed(3))).size,
    span: born.length === 0 ? 0 : Math.max(...born) - Math.min(...born),
    text: added.map((run) => charOf(run, shortSnapshot) ?? '?').join(''),
  })
}
// A character the scan does not queue is drawn at full strength the moment the
// host writes it: it reads as text appearing without arriving.
const dropped = pieceSpans.filter((one) => one.text.replace(/\s+/g, '') !== one.piece.replace(/\s+/g, ''))
report('every character of a short answer is queued', dropped.length === 0,
  dropped.length === 0 ? pieceSpans.map((one) => one.piece + '=' + one.chars).join(' ')
    : 'dropped in ' + dropped.map((one) => one.piece + ': got "' + one.text + '"').join('; '))
const shortQueued = queued(shortState)
const shortOrdered = shortQueued.every((run, at) => at === 0 || shortQueued[at - 1].start <= run.start)
report('every piece of a short answer is queued in order', shortOrdered && shortQueued.length > 0,
  shortQueued.length + ' characters, in order: ' + pieceSpans.map((one) => one.piece + '=' + one.chars).join(' '))

// --- a container that stops streaming still finishes its fade ----------------
// A short answer loses the streaming mark soon after its last characters, and
// the runs queued for them are still fading. Dropping those runs at that moment
// lights the tail of the answer in one go — the "a few characters, then the rest
// at once" a reader sees.
const endState = api.createRevealState()
const endRegistry = new Map()
const endHooks = api.createRevealHighlights(endRegistry, globalThis.Highlight)
const endColor = api.createRunColorPublisher()
const { paint: endPaint, cover: endCover } = api.createRevealPainter(endState, { clearHighlights: endHooks.clearHighlights, showStep: endHooks.showStep, showPending: endHooks.showPending, extendPending: endHooks.extendPending, publishRunColor: endColor, keepLast: endHooks.keepLast })
const endScan = api.createRevealScanner(endState, { publishRunColor: endColor, paint: endPaint, cover: endCover })
streaming.length = 0
endScan(null)
const endBlock = new FakeElement('div')
endBlock.setAttribute('data-streaming', '')
const endTail = new FakeText('开头。')
endBlock.appendChild(endTail)
streaming.push(endBlock)
endScan(null)
endState.clock = 500
endTail.data += '最后一段写完就结束。'
endScan(new Set([endBlock]), new Map([[endBlock, [{ type: 'characterData', target: endTail, addedNodes: [], removedNodes: [] }]]]))
const queuedBeforeEnd = queued(endState).length
// The host takes the mark off: the block is no longer streaming.
endBlock.removeAttribute('data-streaming')
streaming.length = 0
endScan(null)
report('a finished container keeps the fade it still owes', queued(endState).length === queuedBeforeEnd && queuedBeforeEnd > 0,
  queuedBeforeEnd + ' runs before the mark left, ' + queued(endState).length + ' after')

// --- a table the host re-renders on every chunk ---------------------------
// A markdown table is rebuilt cell by cell each time the answer grows: every text
// node is a new node while the text standing in its place is the same. Read by
// node identity the whole table is a rewrite on the first chunk after it mounted,
// and the diff budget then drops the entire batch from the fade, so the rows
// appear at full strength. Read by text, the unchanged cells are unchanged and
// only the new row is an arrival.
const tableState = api.createRevealState()
const tableRegistry = new Map()
const tableHooks = api.createRevealHighlights(tableRegistry, globalThis.Highlight)
const tableColor = api.createRunColorPublisher()
const { paint: tablePaint, cover: tableCover } = api.createRevealPainter(tableState, { clearHighlights: tableHooks.clearHighlights, showStep: tableHooks.showStep, showPending: tableHooks.showPending, extendPending: tableHooks.extendPending, publishRunColor: tableColor, keepLast: tableHooks.keepLast })
const tableScan = api.createRevealScanner(tableState, { publishRunColor: tableColor, paint: tablePaint, cover: tableCover })
streaming.length = 0
tableScan(null)
const tableBlock = new FakeElement('div')
tableBlock.setAttribute('data-streaming', '')
streaming.push(tableBlock)

const tableCells = (rows, cols) => {
  const cells = []
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) cells.push(new FakeText('单元格' + row + col + '的内容。'))
  }
  return cells
}
const cellText = (rows, cols) => {
  let text = ''
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) text += '单元格' + row + col + '的内容。'
  }
  return text
}
/** The text one row carries, built the way the cells are: a two-digit row number makes each cell longer. */
const rowText = (row, cols) => {
  let text = ''
  for (let col = 0; col < cols; col += 1) text += '单元格' + row + col + '的内容。'
  return text
}

tableBlock.replaceChildren(...tableCells(8, 4))
tableScan(null)
const mountedChars = charsIn(queued(tableState))
report('a table mounted whole fades its first rows', mountedChars === cellText(8, 4).length, mountedChars + ' characters for ' + cellText(8, 4).length)

const rounds = []
let tableClock = 100
for (let extra = 1; extra <= 4; extra += 1) {
  tableClock += 40
  tableState.clock = tableClock
  tableBlock.replaceChildren(...tableCells(8 + extra, 4))
  const known = new Set(queued(tableState))
  tableScan(new Set([tableBlock]), new Map([[tableBlock, []]]))
  rounds.push({
    want: rowText(7 + extra, 4).length,
    got: charsIn(queued(tableState).filter((run) => !known.has(run))),
  })
}
report('every new row of a re-rendered table fades', rounds.every((one) => one.got === one.want),
  rounds.map((one) => one.got + '/' + one.want).join(' '))

// A batch is paced by its own size, not swept past in a fixed slice.
//
// A fenced code block is mounted as one batch, and with a fixed ceiling a
// thousand characters and a hundred both finished their fade in the same fifth
// of a second: the whole block appeared to be dumped. The spread now follows the
// rate the curve computes, and every character gets its own moment on it.
const blockFrames = drainFrames(blockState, blockPaint)
report('a batch is drained over frames, not lit at once', blockFrames > 1, blockFrames + ' frames for ' + charsIn(blockQueued) + ' characters')

// And the spread still has a ceiling, so a pathological dump — a restored
// transcript, a rejected answer — does not take half a minute to settle.
const hugeState = api.createRevealState()
const hugeHooks = api.createRevealHighlights(new Map(), globalThis.Highlight)
const { paint: hugePaint, cover: hugeCover } = api.createRevealPainter(hugeState, { clearHighlights: hugeHooks.clearHighlights, showStep: hugeHooks.showStep, showPending: hugeHooks.showPending, extendPending: hugeHooks.extendPending, publishRunColor: api.createRunColorPublisher(), keepLast: hugeHooks.keepLast })
const hugeScan = api.createRevealScanner(hugeState, { publishRunColor: api.createRunColorPublisher(), paint: hugePaint, cover: hugeCover })
streaming.length = 0
hugeScan(null)
const hugeBlock = new FakeElement('div')
hugeBlock.setAttribute('data-streaming', '')
streaming.push(hugeBlock)
hugeScan(null)
const hugeText = new FakeText('长'.repeat(4000))
hugeBlock.appendChild(hugeText)
hugeScan(new Set([hugeBlock]), new Map([[hugeBlock, [{ type: 'childList', target: hugeBlock, addedNodes: [hugeText], removedNodes: [] }]]]))
const hugeFrames = drainFrames(hugeState, hugePaint)
report('a huge batch is still bounded in time', hugeFrames > 0 && hugeFrames * 16.7 <= 30000,
  Math.round(hugeFrames * 16.7) + ' ms over ' + hugeFrames + ' frames for ' + queued(hugeState).length + ' characters')

// A paragraph that arrives in one opening batch does not leave the reveal behind.
//
// The first frame after a batch measured no interval and took nothing, and every
// frame after it drew the reader's four against a model writing three — so the batch
// closed by one a frame and the reveal sat behind it for seconds. The frame now
// earns a full interval, and past the lag it draws the arrival's pace plus a share of
// the backlog.
{
  const behindState = api.createRevealState()
  const behindHooks = api.createRevealHighlights(new Map(), globalThis.Highlight)
  const behindColor = api.createRunColorPublisher()
  const { paint: behindPaint, cover: behindCover } = api.createRevealPainter(behindState, { clearHighlights: behindHooks.clearHighlights, showStep: behindHooks.showStep, showPending: behindHooks.showPending, extendPending: behindHooks.extendPending, publishRunColor: behindColor, keepLast: behindHooks.keepLast })
  const behindScan = api.createRevealScanner(behindState, { publishRunColor: behindColor, paint: behindPaint, cover: behindCover })
  streaming.length = 0
  behindScan(null)
  const behindBlock = new FakeElement('div')
  behindBlock.setAttribute('data-streaming', '')
  streaming.push(behindBlock)
  behindScan(null)
  const behindText = new FakeText('段'.repeat(200))
  behindBlock.appendChild(behindText)
  behindScan(new Set([behindBlock]), new Map([[behindBlock, [{ type: 'childList', target: behindBlock, addedNodes: [behindText], removedNodes: [] }]]]))
  const behindRecord = { type: 'characterData', target: behindText, addedNodes: [], removedNodes: [] }
  const behindTaken = []
  let behindNow = 1000
  for (let frame = 0; frame < 60 && behindState.pendingRuns.length > 0; frame += 1) {
    const before = charsIn(behindState.pendingRuns)
    behindNow += 16.7
    behindPaint(behindNow)
    behindTaken.push(before - charsIn(behindState.pendingRuns))
    if (behindState.pendingRuns.length > 0) {
      behindText.data += '续'.repeat(3)
      behindScan(new Set([behindBlock]), new Map([[behindBlock, [behindRecord]]]))
    }
  }
  report('the first frame after a batch draws something', behindTaken[0] > 0, 'frame 0 drew ' + behindTaken[0])
  // The model writes three a frame throughout, so what matters is that the reveal
  // outruns it: at the reader's four the backlog closed by one a frame and would
  // have taken two hundred; it is now closed well inside a third of that.
  const behindWorst = Math.max(...behindTaken.slice(0, 8))
  report('an opening batch is caught up faster than it grows', behindWorst > 4 + 3,
    'drew up to ' + behindWorst + ' a frame against 3 arriving, ' + behindTaken.length + ' frames')
  // Characters one catch-up frame draws together are stamped a step of the fade
  // apart, so they draw in a row and not as one piece. A frame is shorter than a
  // step, so neighbouring frames can share one; the characters of one frame cannot.
  // They are read as the frame takes them, before the fade retires any of them.
  const behindStamps = []
  {
    const stampState = api.createRevealState()
    const stampHooks = api.createRevealHighlights(new Map(), globalThis.Highlight)
    const stampColor = api.createRunColorPublisher()
    const { paint: stampPaint, cover: stampCover } = api.createRevealPainter(stampState, { clearHighlights: stampHooks.clearHighlights, showStep: stampHooks.showStep, showPending: stampHooks.showPending, extendPending: stampHooks.extendPending, publishRunColor: stampColor, keepLast: stampHooks.keepLast })
    const stampScan = api.createRevealScanner(stampState, { publishRunColor: stampColor, paint: stampPaint, cover: stampCover })
    streaming.length = 0
    stampScan(null)
    const stampBlock = new FakeElement('div')
    stampBlock.setAttribute('data-streaming', '')
    streaming.push(stampBlock)
    stampScan(null)
    const stampText = new FakeText('段'.repeat(200))
    stampBlock.appendChild(stampText)
    stampScan(new Set([stampBlock]), new Map([[stampBlock, [{ type: 'childList', target: stampBlock, addedNodes: [stampText], removedNodes: [] }]]]))
    stampPaint(1000 + 16.7)
    for (const run of stampState.liveRuns) behindStamps.push(run.bornAt)
  }
  report('characters drawn together are a step apart', behindStamps.length > 1 && new Set(behindStamps).size === behindStamps.length,
    behindStamps.length + ' characters in ' + new Set(behindStamps).size + ' steps')
}

// A later batch never waits behind an earlier one: every arrival starts on the
// clock as it stands, so the fade can never fall behind the host's layout.
const queueState = api.createRevealState()
const queueRegistry = new Map()
const queueHooks = api.createRevealHighlights(queueRegistry, globalThis.Highlight)
const queueColor = api.createRunColorPublisher()
const { paint: queuePaint, cover: queueCover } = api.createRevealPainter(queueState, { clearHighlights: queueHooks.clearHighlights, showStep: queueHooks.showStep, showPending: queueHooks.showPending, extendPending: queueHooks.extendPending, publishRunColor: queueColor, keepLast: queueHooks.keepLast })
const queueScan = api.createRevealScanner(queueState, { publishRunColor: queueColor, paint: queuePaint, cover: queueCover })
streaming.length = 0
queueScan(null)
const queueBlock = new FakeElement('div')
queueBlock.setAttribute('data-streaming', '')
const queueTail = new FakeText('开头。')
queueBlock.appendChild(queueTail)
streaming.push(queueBlock)
queueScan(null)
const queueRecord = { type: 'characterData', target: queueTail, addedNodes: [], removedNodes: [] }
queueState.clock = 1000
queueTail.data += '第一小批。'
queueScan(new Set([queueBlock]), new Map([[queueBlock, [queueRecord]]]))
// A second batch keeps its place behind the first: the queue is what makes the
// answer arrive in the order it was written.
const firstBatchFirst = queued(queueState)[0]
queueTail.data += '第二小批。'
queueScan(new Set([queueBlock]), new Map([[queueBlock, [queueRecord]]]))
const queueNow = queued(queueState)
// The head is the same run as before, every run is in text order, and the whole
// text is queued: nothing has been revealed yet, so the queue has to cover all of it.
const queueOrdered = queueNow.every((run, at) => at === 0 || queueNow[at - 1].start + queueNow[at - 1].length <= run.start)
report('a later batch queues behind the earlier one',
  queueNow[0] === firstBatchFirst && queueOrdered && charsIn(queueNow) === queueTail.data.length,
  charsIn(queueNow) + ' characters queued for ' + queueTail.data.length + ', the first still at the head')

// --- a stalled frame advances the fade clock by one slice only --------------
// The fade's age reads off a clock this engine advances, not off the wall: a
// 200 ms stall must not age every queued character by 200 ms at once, which is
// the catch-up lurch that reads as the answer being dumped.
const stallHook = api.createRevealHighlights(new Map(), globalThis.Highlight)
const stallColor = api.createRunColorPublisher()
const stallState = api.createRevealState()
const { paint: stallPaint, cover: stallCover } = api.createRevealPainter(stallState, { clearHighlights: stallHook.clearHighlights, showStep: stallHook.showStep, showPending: stallHook.showPending, extendPending: stallHook.extendPending, publishRunColor: stallColor, keepLast: stallHook.keepLast })
const stallContainer = new FakeElement('div')
stallState.pendingRuns.push({ container: stallContainer, start: 0, length: 1, bornAt: 0 })
stallState.lastFrameAt = 1000
stallPaint(1040)
report('a hitch advances the fade clock by one slice', Math.round(stallState.clock) === 32, 'clock ' + stallState.clock.toFixed(1) + ' ms after a 40 ms gap')

const slowFrameState = api.createRevealState()
const slowFrameHooks = api.createRevealHighlights(new Map(), globalThis.Highlight)
const { paint: slowFramePaint, cover: slowFrameCover } = api.createRevealPainter(slowFrameState, { clearHighlights: slowFrameHooks.clearHighlights, showStep: slowFrameHooks.showStep, showPending: slowFrameHooks.showPending, extendPending: slowFrameHooks.extendPending, publishRunColor: api.createRunColorPublisher(), keepLast: slowFrameHooks.keepLast })
slowFrameState.pendingRuns.push({ container: new FakeElement('div'), start: 0, length: 1, bornAt: 0 })
slowFrameState.lastFrameAt = 1000
slowFramePaint(1120)
report('a slow frame advances the fade clock by its own length', Math.round(slowFrameState.clock) === 120, 'clock ' + slowFrameState.clock.toFixed(1) + ' ms after a 120 ms gap')

const hiddenState = api.createRevealState()
const hiddenHooks = api.createRevealHighlights(new Map(), globalThis.Highlight)
const { paint: hiddenPaint, cover: hiddenCover } = api.createRevealPainter(hiddenState, { clearHighlights: hiddenHooks.clearHighlights, showStep: hiddenHooks.showStep, showPending: hiddenHooks.showPending, extendPending: hiddenHooks.extendPending, publishRunColor: api.createRunColorPublisher(), keepLast: hiddenHooks.keepLast })
hiddenState.pendingRuns.push({ container: new FakeElement('div'), start: 0, length: 1, bornAt: 0 })
hiddenState.lastFrameAt = 1000
hiddenPaint(5000)
report('a hidden page does not advance the fade clock', hiddenState.clock === 0, 'clock ' + hiddenState.clock.toFixed(1) + ' ms after a 4000 ms gap')

// --- a slow stretch of frames does not stand the fade down --------------
// The engine used to give way after eight slow frames and queue nothing while it
// stood down, so every character that arrived in a busy patch was shown at full
// strength: a pause, then the whole block. Measured with the real artifact in a
// real browser, a machine behind on every frame kept 14% of the idle fade.
//
// Its own work is a handful of highlight ranges — one to four milliseconds for
// ten thousand of them — so a machine that is behind is behind for reasons of its
// own. The gate is gone; what is left is that the clock still advances a bounded
// slice per frame, so a stall is repaid over the frames that follow instead of
// in one.
const slowRegistry = new Map()
const slowHook = api.createRevealHighlights(slowRegistry, globalThis.Highlight)
const slowColor = api.createRunColorPublisher()
const slowState = api.createRevealState()
const { paint: slowPaint, cover: slowCover } = api.createRevealPainter(slowState, { clearHighlights: slowHook.clearHighlights, showStep: slowHook.showStep, showPending: slowHook.showPending, extendPending: slowHook.extendPending, publishRunColor: slowColor, keepLast: slowHook.keepLast })
const slowScan = api.createRevealScanner(slowState, { publishRunColor: slowColor, paint: slowPaint, cover: slowCover })

streaming.length = 0
slowScan(null)
const slowBlock = new FakeElement('div')
slowBlock.setAttribute('data-streaming', '')
const slowTail = new FakeText('开头。')
slowBlock.appendChild(slowTail)
streaming.push(slowBlock)
slowScan(null)
const slowRecord = { type: 'characterData', target: slowTail, addedNodes: [], removedNodes: [] }
slowTail.data += '这一批在卡顿之前到达。'
slowScan(new Set([slowBlock]), new Map([[slowBlock, [slowRecord]]]))
report('a batch fades before any stall', queued(slowState).length > 0, queued(slowState).length + ' runs')

// Sixty frames at 200 ms each: far past the eight slow frames that used to make
// the engine give way for 1.2 seconds of its own clock.
let slowNow = 5000
for (let frame = 0; frame < 60; frame += 1) {
  slowNow += 200
  slowPaint(slowNow)
}

// An arrival in the middle of that stretch is queued like any other.
slowTail.data += '卡顿期间到达的一批。'
const knownInStall = new Set(queued(slowState))
slowScan(new Set([slowBlock]), new Map([[slowBlock, [slowRecord]]]))
const queuedInStall = queued(slowState).filter((run) => !knownInStall.has(run)).length
report('an arrival during a slow stretch is still faded', queuedInStall > 0, queuedInStall + ' runs queued')
report('a slow stretch does not empty the queue', queued(slowState).length > 0, queued(slowState).length + ' runs live')

// And the fade still finishes: the clock is a budget of drawn time, so the
// characters run out of it over the frames that follow.
for (let frame = 0; frame < 60; frame += 1) {
  slowNow += 40
  slowPaint(slowNow)
}
report('the fade finishes after a slow stretch', queued(slowState).length === 0, queued(slowState).length + ' runs left')
report('nothing is left painted once the fade is over', slowRegistry.size === 0, slowRegistry.size + ' highlights registered')
report('a finished fade leaves no marks on its container', !slowBlock.hasAttribute('data-dsh-motion-reveal-run'), 'run=' + slowBlock.hasAttribute('data-dsh-motion-reveal-run'))
report('a finished fade leaves no colour key on its element', !slowBlock.hasAttribute('data-dsh-motion-reveal-c'), 'key=' + slowBlock.getAttribute('data-dsh-motion-reveal-c'))

// A later fade on the same element must publish its colour again after the
// previous frame released the mark. A stale cache here would leave the text
// without its highlight colour variable for the new fade.
slowTail.data += '再次到达。'
slowScan(new Set([slowBlock]), new Map([[slowBlock, [{ type: 'characterData', target: slowTail, addedNodes: [], removedNodes: [] }]]]))
slowNow += 16.7
slowPaint(slowNow)
report('a later fade reuses released element marks',
  slowBlock.hasAttribute('data-dsh-motion-reveal-run') && slowBlock.hasAttribute('data-dsh-motion-reveal-c'),
  'run=' + slowBlock.hasAttribute('data-dsh-motion-reveal-run') + ' key=' + slowBlock.getAttribute('data-dsh-motion-reveal-c'))
for (let frame = 0; frame < 60 && queued(slowState).length > 0; frame += 1) {
  slowNow += 16.7
  slowPaint(slowNow)
}
report('the second fade also leaves no marks', queued(slowState).length === 0
  && !slowBlock.hasAttribute('data-dsh-motion-reveal-run') && !slowBlock.hasAttribute('data-dsh-motion-reveal-c'))

const colorSheets = () => document.head.childNodes.filter((node) => node.hasAttribute?.('data-dsh-motion-reveal-colors')).length
const sheetsBeforeDispose = colorSheets()
slowColor.dispose()
report('disposing the colour publisher removes only its generated sheet',
  sheetsBeforeDispose > 0 && colorSheets() === sheetsBeforeDispose - 1,
  sheetsBeforeDispose + ' before, ' + colorSheets() + ' after')

// --- rc.3: the reasoning summary carries its own data-streaming inside the answer -------------
// ReasoningRow in rc.3 marks its collapsed summary span with data-streaming as well. The scan
// must not treat that nested mark as a second container (which would index its text twice and
// hand the painter two overlapping run sets), and the inert TextShimmer copy beside the live
// words must never be queued.
{
  const rc3Outer = new FakeElement('div')
  rc3Outer.setAttribute('data-streaming', '')
  const rc3Answer = new FakeText('回答正文。')
  rc3Outer.appendChild(rc3Answer)
  const thinkRow = new FakeElement('div')
  thinkRow.setAttribute('data-variant', 'think')
  const summary = new FakeElement('span')
  summary.setAttribute('data-streaming', '')
  thinkRow.appendChild(summary)
  const summaryText = new FakeElement('span')
  summary.appendChild(summaryText)
  const shimmer = new FakeElement('span')
  shimmer.setAttribute('data-shimmer', '')
  summaryText.appendChild(shimmer)
  const livePart = new FakeElement('span')
  const liveWords = new FakeText('思考摘要')
  livePart.appendChild(liveWords)
  shimmer.appendChild(livePart)
  const decoration = new FakeElement('span')
  decoration.setAttribute('aria-hidden', 'true')
  decoration.setAttribute('inert', 'inert')
  shimmer.appendChild(decoration)
  const decorationText = new FakeElement('span')
  decorationText.setAttribute('data-shimmer-text', '思考摘要')
  const decorativeWords = new FakeText('思考摘要')
  decorationText.appendChild(decorativeWords)
  decoration.appendChild(decorationText)
  rc3Outer.appendChild(thinkRow)
  const rc3Tail = new FakeText('开头。')
  rc3Outer.appendChild(rc3Tail)
  summary.parentElement = thinkRow
  summaryText.parentElement = summary
  shimmer.parentElement = summaryText
  livePart.parentElement = shimmer
  liveWords.parentElement = livePart
  decoration.parentElement = shimmer
  decorationText.parentElement = decoration
  decorativeWords.parentElement = decorationText
  thinkRow.parentElement = rc3Outer

  streaming.length = 0
  streaming.push(rc3Outer, summary)
  const rc3Registry = new Map()
  const rc3Hooks = api.createRevealHighlights(rc3Registry, globalThis.Highlight)
  const rc3Color = api.createRunColorPublisher()
  const rc3State = api.createRevealState()
  // This engine belongs to the conversation already on the page; without this it would treat
  // the first sight of its container as restored history, as a real session switch does.
  rc3State.sessionId = document.body.getAttribute('data-conversation-session')
  const { paint: rc3Paint, cover: rc3Cover } = api.createRevealPainter(rc3State, { clearHighlights: rc3Hooks.clearHighlights, showStep: rc3Hooks.showStep, showPending: rc3Hooks.showPending, extendPending: rc3Hooks.extendPending, publishRunColor: rc3Color, keepLast: rc3Hooks.keepLast })
  const rc3Scan = api.createRevealScanner(rc3State, { publishRunColor: rc3Color, paint: rc3Paint, cover: rc3Cover })

  report('streamingContainers resolves the nested summary mark to the outer answer',
    typeof api.streamingContainers === 'function' && api.streamingContainers().length === 1 && api.streamingContainers()[0] === rc3Outer,
    'got ' + JSON.stringify((api.streamingContainers?.() ?? []).length))
  report('streamingContainerOf walks from the nested summary to the outer answer',
    api.streamingContainerOf(summary) === rc3Outer && api.streamingContainerOf(livePart) === rc3Outer && api.streamingContainerOf(decoration) === rc3Outer)

  rc3Scan(null)
  const rc3Queued = queued(rc3State)
  const snapshot3 = rc3State.textSnapshots.get(rc3Outer)
  const nodes3 = new Set(snapshot3.entries.map((entry) => entry.node))
  report('rc.3 nested summary is not indexed as a second container',
    rc3State.textSnapshots.has(rc3Outer) && !rc3State.textSnapshots.has(summary),
    'outer=' + rc3State.textSnapshots.has(rc3Outer) + ' summary=' + rc3State.textSnapshots.has(summary))
  report('rc.3 the answer text is queued exactly once across the nested mark',
    rc3Queued.length === '回答正文。'.length + '思考摘要'.length + '开头。'.length,
    rc3Queued.length + ' runs for ' + ("回答正文。".length + "思考摘要".length + "开头。".length) + ' visible chars')
  report('rc.3 the inert TextShimmer copy is never indexed',
    !nodes3.has(decorativeWords) && !rc3Queued.some((run) => run.node === decorativeWords),
    'nodes=' + nodes3.size)
  report('rc.3 the live shimmer text is still indexed', nodes3.has(liveWords) && rc3Queued.some((run) => run.node === liveWords))

  // The next streamed append arrives on the tail; only its new characters may join the queue.
  rc3Tail.data += '又来。'
  const rc3Before = queued(rc3State).length
  rc3Scan(new Set([rc3Outer]), new Map([[rc3Outer, [{ type: 'characterData', target: rc3Tail, addedNodes: [], removedNodes: [] }]]]))
  report('rc.3 an append after the nested mark still queues only the new characters',
    queued(rc3State).length - rc3Before === '又来。'.length,
    (queued(rc3State).length - rc3Before) + ' new runs')
  rc3Color.dispose()
}
// --- arrival pacing, jitter cushion and sub-frame cadence -------------------
{
  const slow = api.createRevealState()
  for (let index = 0; index < 9; index += 1) api.noteRevealArrival(slow, 3, 1000 + index * 150)
  report('a slow steady stream teaches its own pace',
    slow.arrivalCps > 18 && slow.arrivalCps < 23,
    'pace=' + slow.arrivalCps.toFixed(1) + ' cps over ' + slow.arrivalSamples.length + ' samples')
  report('a slow steady stream records its cadence as jitter',
    slow.jitterPeakMs >= 140 && slow.jitterPeakMs <= 160,
    'peak=' + slow.jitterPeakMs.toFixed(1) + 'ms')

  const fast = api.createRevealState()
  for (let index = 0; index < 40; index += 1) api.noteRevealArrival(fast, 4, 3000 + index * 50)
  const beforeGap = fast.arrivalCps
  api.noteRevealArrival(fast, 3, 3000 + 39 * 50 + 500)
  report('a 500ms pause does not collapse the sliding-window pace',
    fast.arrivalCps > beforeGap * 0.65,
    'before=' + beforeGap.toFixed(1) + ' after=' + fast.arrivalCps.toFixed(1))
  report('a 500ms pause raises the jitter cushion',
    fast.jitterPeakMs >= 500 && fast.jitterPeakMs <= 500.1,
    'peak=' + fast.jitterPeakMs.toFixed(1) + 'ms')
  report('the buffer target grows with the observed gap',
    api.revealTargetBacklog(80, 0) === 44 && api.revealTargetBacklog(80, 800) >= 80,
    'default=' + api.revealTargetBacklog(80, 0) + ' after-gap=' + api.revealTargetBacklog(80, 800))
  report('the buffer target stays bounded at both ends',
    api.revealTargetBacklog(8, 0) === 6 && api.revealTargetBacklog(400, 5000) === 160,
    'slow=' + api.revealTargetBacklog(8, 0) + ' fast=' + api.revealTargetBacklog(400, 5000))

  const learned = fast.arrivalCps
  api.noteRevealArrival(fast, 4, 3000 + 39 * 50 + 500 + 3000)
  report('a long silence keeps the learned pace and starts a fresh window',
    fast.arrivalSamples.length === 1 && fast.jitterPeakMs === 0 && fast.arrivalCps === learned,
    'samples=' + fast.arrivalSamples.length + ' peak=' + fast.jitterPeakMs + ' pace=' + fast.arrivalCps)

  // Sub-frame pacing: 10 characters a second is one character every ~6 frames at 60 Hz.
  const cadenceState = api.createRevealState()
  const cadenceHooks = api.createRevealHighlights(new Map(), globalThis.Highlight)
  const cadenceColor = api.createRunColorPublisher()
  const { paint: cadencePaint } = api.createRevealPainter(cadenceState, { clearHighlights: cadenceHooks.clearHighlights, showStep: cadenceHooks.showStep, showPending: cadenceHooks.showPending, extendPending: cadenceHooks.extendPending, publishRunColor: cadenceColor, keepLast: cadenceHooks.keepLast })
  cadenceState.arrivalCps = 10
  cadenceState.lastArrivalAt = 1000
  for (let index = 0; index < 6; index += 1) cadenceState.pendingRuns.push({ container: new FakeElement('div'), start: index, length: 1, bornAt: 0 })
  cadenceState.lastFrameAt = 1000
  const cadenceTaken = []
  let cadenceNow = 1000
  for (let frame = 0; frame < 26; frame += 1) {
    cadenceNow += 16.7
    const before = cadenceState.pendingRuns.length
    cadencePaint(cadenceNow)
    cadenceTaken.push(before - cadenceState.pendingRuns.length)
  }
  report('a sub-frame pace advances on fractional budget instead of one a frame',
    cadenceTaken[0] === 1 && cadenceTaken.slice(1).some((count) => count === 0)
      && cadenceTaken.reduce((total, count) => total + count, 0) <= 6
      && cadenceTaken.slice(8, 22).filter((count) => count > 0).length <= 6,
    'taken=' + cadenceTaken.join(','))
  if (cadenceState.cancelPaintFrame !== null) cadenceState.cancelPaintFrame()
  cadenceColor.dispose()

  // A pause inside the cushion is paced at the learned rate, not sped up: the
  // cushion is exactly what is there to be spent on the pause.
  const holdState = api.createRevealState()
  const holdHooks = api.createRevealHighlights(new Map(), globalThis.Highlight)
  const holdColor = api.createRunColorPublisher()
  const { paint: holdPaint } = api.createRevealPainter(holdState, { clearHighlights: holdHooks.clearHighlights, showStep: holdHooks.showStep, showPending: holdHooks.showPending, extendPending: holdHooks.extendPending, publishRunColor: holdColor, keepLast: holdHooks.keepLast })
  holdState.arrivalCps = 80
  holdState.lastArrivalAt = 500
  holdState.lastFrameAt = 983.3
  for (let index = 0; index < 40; index += 1) holdState.pendingRuns.push({ container: new FakeElement('div'), start: index, length: 1, bornAt: 0 })
  holdPaint(1000)
  const heldAtPause = 40 - holdState.pendingRuns.length
  report('a pause inside the cushion drains at the learned pace, not the idle sprint',
    heldAtPause === 1,
    'at 80 cps and 500ms idle, one 16.7ms frame took ' + heldAtPause + ' character(s)')
  holdState.lastArrivalAt = 500
  holdState.lastFrameAt = 1483.3
  const beforeTail = holdState.pendingRuns.length
  holdPaint(1500)
  const tailTaken = beforeTail - holdState.pendingRuns.length
  report('after the drain delay the tail finally drains faster',
    tailTaken >= 2,
    'after 1000ms idle one frame took ' + tailTaken + ' characters')
  if (holdState.cancelPaintFrame !== null) holdState.cancelPaintFrame()
  holdColor.dispose()

  const idleState = api.createRevealState()
  const idleHooks = api.createRevealHighlights(new Map(), globalThis.Highlight)
  const { paint: idlePaint } = api.createRevealPainter(idleState, { clearHighlights: idleHooks.clearHighlights, showStep: idleHooks.showStep, showPending: idleHooks.showPending, extendPending: idleHooks.extendPending, publishRunColor: api.createRunColorPublisher(), keepLast: idleHooks.keepLast })
  idleState.lastFrameAt = 1000
  idleState.queueDebt = 0.5
  idleState.pendingCovered = 3
  idlePaint(1050)
  report('an empty queue returns the engine to a clean idle clock',
    idleState.lastFrameAt === 0 && idleState.queueDebt === 0 && idleState.pendingCovered === 0,
    'last=' + idleState.lastFrameAt + ' debt=' + idleState.queueDebt + ' covered=' + idleState.pendingCovered)
}
console.log(failures === 0 ? 'all checks passed' : failures + ' check(s) failed')
process.exit(failures === 0 ? 0 : 1)
