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
  constructor(data) { this.data = data; this.parentElement = null; this.isConnected = true }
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
  }
  appendChild(node) { this.childNodes.push(node); node.parentElement = this; return node }
  /** Every child is a new node, the way a markdown table is re-rendered cell by cell. */
  replaceChildren(...nodes) { this.childNodes = []; for (const node of nodes) this.appendChild(node) }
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
  "    globalThis.__SMOKE__ = { createRevealState, createRevealScanner, createRevealPainter, createRevealHighlights, createRunColorPublisher, appendRevealSnapshot };\n    return {\n      inject: ['slots'],",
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
  const { clearHighlights, showStep } = api.createRevealHighlights(registry, globalThis.Highlight)
  const publishRunColor = api.createRunColorPublisher()
  const paint = api.createRevealPainter(state, { clearHighlights, showStep, publishRunColor })
  const scan = api.createRevealScanner(state, { publishRunColor, paint })
  return { state, scan }
}

/** Every run the engine queued, as comparable text: container offset, length, and the character. */
function runsOf(state, tail) {
  return state.liveRuns.map((run) => ({ start: run.start, length: run.length, text: tail.data.slice(run.start, run.start + run.length) }))
}

// --- the two arms: identical streams, one through each path ---
const a = build()
const engineA = makeEngine(a.container)
engineA.scan(new Set([a.container]))
const queuedA = []
for (let piece = 0; piece < PIECES; piece += 1) {
  a.tail.data += CHUNK
  const record = { type: 'characterData', target: a.tail, addedNodes: [], removedNodes: [] }
  const before = engineA.state.liveRuns.length
  engineA.scan(new Set([a.container]), new Map([[a.container, [record]]]))
  for (let index = before; index < engineA.state.liveRuns.length; index += 1) queuedA.push(engineA.state.liveRuns[index])
}

const b = build()
const engineB = makeEngine(b.container)
engineB.scan(new Set([b.container]))
const queuedB = []
for (let piece = 0; piece < PIECES; piece += 1) {
  b.tail.data += CHUNK
  const before = engineB.state.liveRuns.length
  engineB.scan(new Set([b.container]))
  for (let index = before; index < engineB.state.liveRuns.length; index += 1) queuedB.push(engineB.state.liveRuns[index])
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
const switchPaint = api.createRevealPainter(switchState, { clearHighlights: switchHooks.clearHighlights, showStep: switchHooks.showStep, publishRunColor: switchColor })
const switchScan = api.createRevealScanner(switchState, { publishRunColor: switchColor, paint: switchPaint })

// The first conversation has an answer on the page that is still arriving.
const firstAnswer = new FakeElement('div')
firstAnswer.setAttribute('data-streaming', '')
const firstTail = new FakeText('开场白。')
firstAnswer.appendChild(firstTail)
streaming.push(firstAnswer)
switchScan(null)
firstTail.data += '第一段流式内容。'
const beforeFirst = switchState.liveRuns.length
switchScan(new Set([firstAnswer]), new Map([[firstAnswer, [{ type: 'characterData', target: firstTail, addedNodes: [], removedNodes: [] }]]]))
report('a live answer in the first conversation fades', switchState.liveRuns.length > beforeFirst, (switchState.liveRuns.length - beforeFirst) + ' runs')

// Coming back to another session mounts its answer whole.
document.body.attributes.set('data-conversation-session', 'session-b')
const restored = new FakeElement('div')
restored.setAttribute('data-streaming', '')
restored.appendChild(new FakeText('恢复出来的历史回答，整段一次性挂载。'))
streaming.length = 0
streaming.push(restored)
switchScan(null)
report('a restored answer does not fade in', switchState.liveRuns.length === 0, switchState.liveRuns.length + ' runs queued')

// A stream that starts in the new conversation still fades.
const liveTail = new FakeText('新的回答开头。')
restored.appendChild(liveTail)
switchScan(null)
const beforeNew = switchState.liveRuns.length
liveTail.data += '继续写。'
switchScan(new Set([restored]), new Map([[restored, [{ type: 'characterData', target: liveTail, addedNodes: [], removedNodes: [] }]]]))
report('the new conversation still fades its own stream', switchState.liveRuns.length > beforeNew, (switchState.liveRuns.length - beforeNew) + ' runs')

// --- a block mounted whole while the answer streams still fades -------------
// A table and a code fence are mounted as one block, already carrying hundreds
// of characters. That is an arrival, not a restored transcript: the engine met
// the container after it was already streaming, so its opening text has to fade
// like any other new text rather than appear at full strength.
const lateRegistry = new Map()
const lateHooks = api.createRevealHighlights(lateRegistry, globalThis.Highlight)
const lateColor = api.createRunColorPublisher()
const lateState = api.createRevealState()
const latePaint = api.createRevealPainter(lateState, { clearHighlights: lateHooks.clearHighlights, showStep: lateHooks.showStep, publishRunColor: lateColor })
const lateScan = api.createRevealScanner(lateState, { publishRunColor: lateColor, paint: latePaint })

// The conversation stands; the engine takes its baseline with no container yet.
streaming.length = 0
lateScan(null)

const lateBlock = new FakeElement('div')
lateBlock.setAttribute('data-streaming', '')
const lateText = new FakeText('一段整块挂载的长回答正文。'.repeat(20))
lateBlock.appendChild(lateText)
streaming.push(lateBlock)
lateScan(null)
report('a long streaming block mounted whole fades', lateState.liveRuns.length > 0, lateState.liveRuns.length + ' runs')

// --- one block arrives at one moment, and blocks keep their order -----------
// A batch that carries several blocks spends its stagger between them, never
// between the characters of one block: a step per character would queue the
// whole batch inside one fade and light it in a single instant.
const blockRegistry = new Map()
const blockHooks = api.createRevealHighlights(blockRegistry, globalThis.Highlight)
const blockColor = api.createRunColorPublisher()
const blockState = api.createRevealState()
const blockPaint = api.createRevealPainter(blockState, { clearHighlights: blockHooks.clearHighlights, showStep: blockHooks.showStep, publishRunColor: blockColor })
const blockScan = api.createRevealScanner(blockState, { publishRunColor: blockColor, paint: blockPaint })

streaming.length = 0
blockScan(null)
const table = new FakeElement('div')
table.setAttribute('data-streaming', '')
for (let index = 0; index < 12; index += 1) table.appendChild(new FakeText('第' + index + '行的一段表格文字。'))
streaming.push(table)
blockScan(null)

// A batch is cut into at most sixteen slots by where its characters stand in it,
// so a single-node arrival sweeps like a wider one, and a block mounted whole
// does not ask for one moment per character.
const slotMoments = new Set(blockState.liveRuns.map((run) => run.bornAt.toFixed(3)))
report('a batch is cut into at most sixteen moments', slotMoments.size > 1 && slotMoments.size <= 16, slotMoments.size + ' distinct moments for ' + blockState.liveRuns.length + ' characters')

// The case a reader reported: a short answer arrives a few characters at a time,
// and then the rest appears in one go. The stream's commonest batch appends to
// the one text node it has been appending to all along, so a stagger spent
// between nodes gives that node one moment and the whole rest lights at once.
const shortState = api.createRevealState()
const shortRegistry = new Map()
const shortHooks = api.createRevealHighlights(shortRegistry, globalThis.Highlight)
const shortColor = api.createRunColorPublisher()
const shortPaint = api.createRevealPainter(shortState, { clearHighlights: shortHooks.clearHighlights, showStep: shortHooks.showStep, publishRunColor: shortColor })
const shortScan = api.createRevealScanner(shortState, { publishRunColor: shortColor, paint: shortPaint })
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
  const known = new Set(shortState.liveRuns)
  shortScan(new Set([shortBlock]), new Map([[shortBlock, [shortRecord]]]))
  const added = shortState.liveRuns.filter((run) => !known.has(run))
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
const wrong = pieceSpans.filter((one) => one.chars > 0 && one.moments !== one.want)
report('every piece of a short answer sweeps by position', wrong.length === 0,
  pieceSpans.map((one) => one.piece + ':' + one.moments + '/' + one.chars).join(' '))
const lastPiece = pieceSpans[pieceSpans.length - 1]
report('the last piece of a short answer is not one moment', lastPiece.moments > 1 && lastPiece.span > 0,
  lastPiece.moments + ' moments across ' + lastPiece.span.toFixed(1) + ' ms')

// --- a container that stops streaming still finishes its fade ----------------
// A short answer loses the streaming mark soon after its last characters, and
// the runs queued for them are still fading. Dropping those runs at that moment
// lights the tail of the answer in one go — the "a few characters, then the rest
// at once" a reader sees.
const endState = api.createRevealState()
const endRegistry = new Map()
const endHooks = api.createRevealHighlights(endRegistry, globalThis.Highlight)
const endColor = api.createRunColorPublisher()
const endPaint = api.createRevealPainter(endState, { clearHighlights: endHooks.clearHighlights, showStep: endHooks.showStep, publishRunColor: endColor })
const endScan = api.createRevealScanner(endState, { publishRunColor: endColor, paint: endPaint })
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
const queuedBeforeEnd = endState.liveRuns.length
// The host takes the mark off: the block is no longer streaming.
endBlock.removeAttribute('data-streaming')
streaming.length = 0
endScan(null)
report('a finished container keeps the fade it still owes', endState.liveRuns.length === queuedBeforeEnd && queuedBeforeEnd > 0,
  queuedBeforeEnd + ' runs before the mark left, ' + endState.liveRuns.length + ' after')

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
const tablePaint = api.createRevealPainter(tableState, { clearHighlights: tableHooks.clearHighlights, showStep: tableHooks.showStep, publishRunColor: tableColor })
const tableScan = api.createRevealScanner(tableState, { publishRunColor: tableColor, paint: tablePaint })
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
const mountedRuns = tableState.liveRuns.length
report('a table mounted whole fades its first rows', mountedRuns === cellText(8, 4).length, mountedRuns + ' runs for ' + cellText(8, 4).length + ' characters')

const rounds = []
let tableClock = 100
for (let extra = 1; extra <= 4; extra += 1) {
  tableClock += 40
  tableState.clock = tableClock
  tableBlock.replaceChildren(...tableCells(8 + extra, 4))
  const known = new Set(tableState.liveRuns)
  tableScan(new Set([tableBlock]), new Map([[tableBlock, []]]))
  rounds.push({
    want: rowText(7 + extra, 4).length,
    got: tableState.liveRuns.filter((run) => !known.has(run)).length,
  })
}
report('every new row of a re-rendered table fades', rounds.every((one) => one.got === one.want),
  rounds.map((one) => one.got + '/' + one.want).join(' '))

// The spread a batch may take is capped at half a fade. A character waiting for
// its turn is already laid out by the host, so a longer spread is a region the
// reader watches arrive late — which is the stutter of a fade that cannot keep
// up with the layout.
const blockSpan = Math.max(...blockState.liveRuns.map((run) => run.bornAt)) - Math.min(...blockState.liveRuns.map((run) => run.bornAt))
report('a batch never spreads past half a fade', blockSpan > 0 && blockSpan <= 120, blockSpan.toFixed(1) + ' ms for ' + blockState.liveRuns.length + ' characters')

// A later batch never waits behind an earlier one: every arrival starts on the
// clock as it stands, so the fade can never fall behind the host's layout.
const queueState = api.createRevealState()
const queueRegistry = new Map()
const queueHooks = api.createRevealHighlights(queueRegistry, globalThis.Highlight)
const queueColor = api.createRunColorPublisher()
const queuePaint = api.createRevealPainter(queueState, { clearHighlights: queueHooks.clearHighlights, showStep: queueHooks.showStep, publishRunColor: queueColor })
const queueScan = api.createRevealScanner(queueState, { publishRunColor: queueColor, paint: queuePaint })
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
const firstBatchStart = Math.min(...queueState.liveRuns.map((run) => run.bornAt))
// The clock stands still between the two batches: no frame ran.
queueTail.data += '第二小批。'
queueScan(new Set([queueBlock]), new Map([[queueBlock, [queueRecord]]]))
const laterStarts = queueState.liveRuns.map((run) => run.bornAt).filter((born) => born > firstBatchStart)
report('a later batch does not queue behind an earlier one', laterStarts.length > 0 && Math.min(...laterStarts) <= firstBatchStart + 120,
  'later batch starts at ' + Math.min(...laterStarts).toFixed(1) + ' after a first at ' + firstBatchStart.toFixed(1))

// --- a stalled frame advances the fade clock by one slice only --------------
// The fade's age reads off a clock this engine advances, not off the wall: a
// 200 ms stall must not age every queued character by 200 ms at once, which is
// the catch-up lurch that reads as the answer being dumped.
const stallHook = api.createRevealHighlights(new Map(), globalThis.Highlight)
const stallColor = api.createRunColorPublisher()
const stallState = api.createRevealState()
const stallPaint = api.createRevealPainter(stallState, { clearHighlights: stallHook.clearHighlights, showStep: stallHook.showStep, publishRunColor: stallColor })
const stallContainer = new FakeElement('div')
stallState.liveRuns.push({ container: stallContainer, start: 0, length: 1, bornAt: 0, colorElement: null, group: 1 })
stallState.lastFrameAt = 1000
stallPaint(1200, true)
report('a stalled frame advances the fade clock by one slice', Math.round(stallState.clock) === 32, 'clock ' + stallState.clock.toFixed(1) + ' ms after a 200 ms gap')

// --- a yield expires and the fade comes back -------------------------------
// Every deadline the engine keeps is written on its own fade clock. Written on
// the wall clock instead, it would be unreachable: the fade clock starts at zero
// and gains at most 32 ms a frame, so one slow stretch would end the fade for the
// rest of the session and every later answer would appear whole.
const yieldHook = api.createRevealHighlights(new Map(), globalThis.Highlight)
const yieldColor = api.createRunColorPublisher()
const yieldState = api.createRevealState()
const yieldPaint = api.createRevealPainter(yieldState, { clearHighlights: yieldHook.clearHighlights, showStep: yieldHook.showStep, publishRunColor: yieldColor })
const yieldScan = api.createRevealScanner(yieldState, { publishRunColor: yieldColor, paint: yieldPaint })

streaming.length = 0
yieldScan(null)
const yieldBlock = new FakeElement('div')
yieldBlock.setAttribute('data-streaming', '')
const yieldTail = new FakeText('开头。')
yieldBlock.appendChild(yieldTail)
streaming.push(yieldBlock)
yieldScan(null)
const charRecord = { type: 'characterData', target: yieldTail, addedNodes: [], removedNodes: [] }
yieldTail.data += '这一批还在正常淡入。'
yieldScan(new Set([yieldBlock]), new Map([[yieldBlock, [charRecord]]]))
report('a batch fades before any stall', yieldState.liveRuns.length > 0, yieldState.liveRuns.length + ' runs')

// Eight slow frames in a row make the engine give way.
let stallNow = 5000
for (let frame = 0; frame < 12; frame += 1) {
  stallNow += 120
  yieldPaint(stallNow, true)
}
report('a stall makes the engine give way', yieldState.yieldUntil > yieldState.clock, 'deadline ' + yieldState.yieldUntil.toFixed(0) + ' on a clock at ' + yieldState.clock.toFixed(0))

yieldTail.data += '让位期间到达的一批。'
yieldScan(new Set([yieldBlock]), new Map([[yieldBlock, [charRecord]]]))
report('an arrival during the yield is not faded', yieldState.liveRuns.length === 0, yieldState.liveRuns.length + ' runs')

// The clock gains at most 32 ms a frame, so the deadline needs a couple of dozen
// frames to come round. A deadline on the wall clock would never come round here.
for (let frame = 0; frame < 200; frame += 1) {
  stallNow += 40
  yieldPaint(stallNow, false)
}
yieldTail.data += '让位结束后到达的一批。'
yieldScan(new Set([yieldBlock]), new Map([[yieldBlock, [charRecord]]]))
report('the fade comes back after the yield', yieldState.liveRuns.length > 0, yieldState.liveRuns.length + ' runs after the deadline passed')

console.log('')
console.log(failures === 0 ? 'all checks passed' : failures + ' check(s) failed')
process.exit(failures === 0 ? 0 : 1)
