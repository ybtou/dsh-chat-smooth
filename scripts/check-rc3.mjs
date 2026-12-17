/**
 * rc.3 contract checks: the host marks this release adds, and the upstream CSS
 * tokens that release no longer writes.
 *
 *  - RunningStatus in rc.3 is `row > span.runningContent > (whale icon, TextShimmer)`.
 *    The vendored waiting-line stylesheet still asks for the upstream
 *    `data-dsh-claude-part` tokens; markRunningParts() writes them while our
 *    line stands in the row and restores the host's exact attribute afterwards.
 *  - The package manifest and client inject list still name the rc.3 client
 *    module ids this bundle orders itself by.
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

// --- rc.3 running row: parts the waiting stylesheet reads ---------------------
function runningRow() {
  const content = new FakeElement('span')
  const icon = new FakeElement('span')
  icon.setAttribute('aria-hidden', 'true')
  const words = new FakeElement('span')
  content.appendChild(icon)
  content.appendChild(words)
  return { content, icon, words }
}
{
  const { content, icon, words } = runningRow()
  const undo = vendor.markRunningParts(words)
  check('rc.3 running content parent gets the running-content token', content.getAttribute('data-dsh-claude-part') === 'running-content', String(content.getAttribute('data-dsh-claude-part')))
  check('rc.3 decorative whale gets the running-icon token', icon.getAttribute('data-dsh-claude-part') === 'running-icon', String(icon.getAttribute('data-dsh-claude-part')))
  check('the host words element itself is not marked', !words.hasAttribute('data-dsh-claude-part'))
  undo()
  check('undo restores both host attributes to absent', !content.hasAttribute('data-dsh-claude-part') && !icon.hasAttribute('data-dsh-claude-part'))
}
{
  const { content, icon, words } = runningRow()
  content.setAttribute('data-dsh-claude-part', 'keep-me')
  const undo = vendor.markRunningParts(words)
  check('a pre-existing host token is kept beside running-content', content.getAttribute('data-dsh-claude-part') === 'keep-me running-content', String(content.getAttribute('data-dsh-claude-part')))
  undo()
  check('undo restores the pre-existing host token exactly', content.getAttribute('data-dsh-claude-part') === 'keep-me' && !icon.hasAttribute('data-dsh-claude-part'), String(content.getAttribute('data-dsh-claude-part')))
}
{
  const { content, icon, words } = runningRow()
  icon.setAttribute('data-dsh-claude-part', 'host running-icon')
  const undo = vendor.markRunningParts(words)
  check('a token already present is not duplicated', icon.getAttribute('data-dsh-claude-part') === 'host running-icon')
  undo()
  check('undo leaves an untouched host value alone', icon.getAttribute('data-dsh-claude-part') === 'host running-icon' && content.getAttribute('data-dsh-claude-part') === null)
}
// --- rc.3 client module contract ---------------------------------------------
check('the package still declares the rc.3 client inject packages',
  Array.isArray(pkg.dsh?.client?.inject) && pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-chat') && pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-conversation') && pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-settings-general'), JSON.stringify(pkg.dsh?.client?.inject))
check('the client inject list includes the rc.3 session controller used by stream trim',
  Array.isArray(pkg.dsh?.client?.inject) && pkg.dsh.client.inject.includes('@deepseek-ai/dsh-api-session-controller'), JSON.stringify(pkg.dsh?.client?.inject))
check('the client module is still immediately loaded on the web platform', pkg.dsh?.client?.platform === 'web' && pkg.dsh?.client?.immediately === true)
check('the engines range admits 0.3.0-rc.3', /<0\.4\.0-0/.test(pkg.engines?.dsh ?? '') && /0\.3\.0/.test(pkg.engines?.dsh ?? ''), pkg.engines?.dsh)
check('the package ships the host diagnostics and archive modules', Array.isArray(pkg.files) && pkg.files.includes('lib'), JSON.stringify(pkg.files))
const host = await import('../index.js')
check('the host entry exports apply and name for rc.3 Cordis', typeof host.apply === 'function' && host.name === 'dsh-chat-smooth', typeof host.apply + ' / ' + host.name)

console.log(failures === 0 ? 'rc.3 contract checks passed' : failures + ' check(s) failed')
process.exit(failures === 0 ? 0 : 1)
