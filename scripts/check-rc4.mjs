/**
 * rc.4 contract checks: the one host behaviour rc.4 changes that this plugin
 * reads, plus the manifest range that has to keep rc.3 working beside it.
 *
 *  - DSH 0.3.0-rc.4 lets a bash call omit `description`. Its terminal card still
 *    titles the call with the command; the waiting line's precise wording does
 *    the same by falling back to the command when the description is absent.
 *  - rc.3 still requires a description; a present description must win in both
 *    versions, and a preparing call or a non-shell tool must not be read early.
 */
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const vendorArtifact = await readFile(resolve(here, '..', 'vendor', 'bundle.js'), 'utf8')
const pkg = JSON.parse(await readFile(resolve(here, '..', 'package.json'), 'utf8'))

class FakeElement {
  constructor(tag) {
    this.tagName = String(tag).toUpperCase()
    this.nodeType = 1
    this.children = []
    this.attributes = new Map()
  }
  appendChild(child) { this.children.push(child); child.parentElement = this; return child }
  setAttribute(k, v) { this.attributes.set(k, String(v)) }
  getAttribute(k) { return this.attributes.has(k) ? this.attributes.get(k) : null }
  hasAttribute(k) { return this.attributes.has(k) }
  removeAttribute(k) { this.attributes.delete(k) }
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

globalThis.window = globalThis
globalThis.document = document
globalThis.localStorage = { getItem: () => null, setItem() {} }
globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
globalThis.requestAnimationFrame = () => 1
globalThis.cancelAnimationFrame = () => {}
globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
globalThis.MutationObserver = class { observe() {} disconnect() {} takeRecords() { return [] } }
globalThis.Element = FakeElement
globalThis.HTMLElement = FakeElement
globalThis.Node = class {}
globalThis.CSS = { highlights: new Map() }
globalThis.getComputedStyle = () => ({ getPropertyValue: () => '', setProperty() {} })
globalThis.__DSH_CHAT_SMOOTH_PREFS__ = { prefs: () => ({}), subscribe: () => () => {}, reduced: () => false }

const vendor = new Function(vendorArtifact + '; return __DSH_CHAT_SMOOTH_VENDOR__;')()
let failures = 0
const check = (label, ok, detail = '') => {
  console.log((ok ? 'ok   ' : 'FAIL ') + label + (detail === '' ? '' : ' :: ' + detail))
  if (!ok) failures += 1
}

function startedCall(name, args, phase = 'start') {
  return { kind: 'tool-call', phase, name, turn: 1, argsRaw: JSON.stringify(args) }
}
function snapshotFor(call) {
  return {
    timeline: { turns: new Map([[1, { turn: 1, status: 'open', steps: [] }]]) },
    legacy: { runningCalls: [call] },
  }
}

// --- rc.4 bash calls may omit description ------------------------------------
{
  const call = startedCall('bash', { command: 'git status' })
  check('rc.4 bash without description falls back to its command',
    vendor.callDescription(call) === 'git status', String(vendor.callDescription(call)))
}
{
  const call = startedCall('bash', { command: 'git status', description: 'Show working tree status' })
  check('rc.3/rc.4 a present description still wins',
    vendor.callDescription(call) === 'Show working tree status', String(vendor.callDescription(call)))
}
{
  const call = startedCall('bash', { command: 'npm   run build\n  npm test' })
  check('rc.4 command fallback keeps the first line and collapses whitespace',
    vendor.callDescription(call) === 'npm run build', String(vendor.callDescription(call)))
}
{
  const call = startedCall('bash', { command: 'pwd', description: '   ' })
  check('rc.4 a blank description falls back to the command',
    vendor.callDescription(call) === 'pwd', String(vendor.callDescription(call)))
}
{
  const call = startedCall('bash', {})
  check('rc.4 bash without a command or description yields no detail',
    vendor.callDescription(call) === null, String(vendor.callDescription(call)))
}
{
  const call = startedCall('bash', { command: 'git status' }, 'preparing')
  check('rc.4 a preparing call is not read early',
    vendor.callDescription(call) === null, String(vendor.callDescription(call)))
}
{
  const call = startedCall('read', { file_path: 'src/index.ts' })
  check('rc.4 a non-shell tool without description stays generic',
    vendor.callDescription(call) === null, String(vendor.callDescription(call)))
}
{
  const call = startedCall('pwsh', { command: 'Get-Location' })
  check('the shell fallback also covers pwsh if its call omits description',
    vendor.callDescription(call) === 'Get-Location', String(vendor.callDescription(call)))
}

// --- waiting-line words ------------------------------------------------------
{
  const call = startedCall('bash', { command: 'git status' })
  const snapshot = snapshotFor(call)
  const turn = snapshot.timeline.turns.get(1)
  const precise = vendor.activityWords(snapshot, turn, true)
  check('rc.4 precise waiting words carry the command as call detail',
    precise !== null && precise.key === null && precise.text === 'git status' && precise.aboutCall === 'detail', JSON.stringify(precise))
  const simple = vendor.activityWords(snapshot, turn, false)
  check('rc.4 simple waiting words stay generic',
    simple !== null && simple.key === 'chatWaitTools' && simple.aboutCall === 'generic', JSON.stringify(simple))
}
{
  const call = startedCall('bash', { command: 'git status', description: 'Show working tree status' })
  const snapshot = snapshotFor(call)
  const precise = vendor.activityWords(snapshot, snapshot.timeline.turns.get(1), true)
  check('rc.3/rc.4 precise waiting words still prefer the description',
    precise !== null && precise.key === null && precise.text === 'Show working tree status' && precise.aboutCall === 'detail', JSON.stringify(precise))
}
{
  const call = startedCall('grep', { pattern: 'foo' })
  const snapshot = snapshotFor(call)
  const precise = vendor.activityWords(snapshot, snapshot.timeline.turns.get(1), true)
  check('rc.4 a non-shell call with nothing to say falls back to generic words',
    precise !== null && precise.key === 'chatWaitTools' && precise.aboutCall === 'generic', JSON.stringify(precise))
}

// --- manifest ----------------------------------------------------------------
const range = pkg.engines?.dsh ?? ''
check('the engines range admits both 0.3.0-rc.3 and 0.3.0-rc.4',
  /^>=0\.3\.0-alpha\.1 <0\.4\.0-0$/.test(range), range)
check('the client still declares the rc.3/rc.4 inject packages',
  Array.isArray(pkg.dsh?.client?.inject) && pkg.dsh.client.inject.includes('@deepseek-ai/dsh-api-session-controller') && pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-conversation'), JSON.stringify(pkg.dsh?.client?.inject))

console.log(failures === 0 ? 'rc.4 contract checks passed' : failures + ' check(s) failed')
process.exit(failures === 0 ? 0 : 1)
