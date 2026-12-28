/**
 * rc.5 contract and synced-helper checks.
 *
 * DSH 0.3.0-rc.5 (GitHub tag dsh-v0.3.0-rc.5) lets `pwsh` execute with an
 * omitted description while keeping the model schema strict, and keeps a
 * timed-out foreground shell result generic when it continues as a background
 * job. This check covers the waiting-line reading of those calls, the new
 * corner-dots loader and the chat-follow stack measurement against rc.5 source.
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
    this.parentElement = null
    this.children = []
    this.attributes = new Map()
    this.style = {}
    this.className = ''
    this.isConnected = true
    this.rect = { left: 0, top: 0, width: 640, height: 0, right: 640, bottom: 0 }
    this.animations = []
    this.nextElementSibling = null
  }
  append(...nodes) { for (const node of nodes) this.appendChild(node) }
  appendChild(node) {
    if (node.parentElement !== null) {
      const at = node.parentElement.children.indexOf(node)
      if (at >= 0) node.parentElement.children.splice(at, 1)
    }
    node.parentElement = this
    this.children.push(node)
    return node
  }
  remove() {
    if (this.parentElement === null) return
    const at = this.parentElement.children.indexOf(this)
    if (at >= 0) this.parentElement.children.splice(at, 1)
    this.parentElement = null
    this.isConnected = false
  }
  setAttribute(k, v) { this.attributes.set(k, String(v)) }
  getAttribute(k) { return this.attributes.has(k) ? this.attributes.get(k) : null }
  hasAttribute(k) { return this.attributes.has(k) }
  removeAttribute(k) { this.attributes.delete(k) }
  getBoundingClientRect() { return this.rect }
  matches(selector) {
    const m = /^\[([^=\]]+)(?:="([^"]*)")?\]$/.exec(selector)
    if (m === null) return selector === this.tagName.toLowerCase()
    return m[2] === undefined ? this.hasAttribute(m[1]) : this.getAttribute(m[1]) === m[2]
  }
  closest(selector) {
    let node = this
    while (node !== null) {
      if (typeof node.matches === 'function' && node.matches(selector)) return node
      node = node.parentElement
    }
    return null
  }
  querySelector(selector) {
    if (selector === 'button') return this.children.find(child => child.tagName === 'BUTTON') ?? null
    const queue = [...this.children]
    while (queue.length > 0) {
      const node = queue.shift()
      if (typeof node.matches === 'function' && node.matches(selector)) return node
      if (Array.isArray(node.children)) queue.push(...node.children)
    }
    return null
  }
  querySelectorAll() { return [] }
  animate(keyframes, options) {
    const animation = new FakeAnimation(this, keyframes, options)
    this.animations.push(animation)
    return animation
  }
}

class FakeAnimation {
  constructor(target, keyframes, options) {
    this.target = target
    this.keyframes = keyframes
    this.options = options
    this.currentTime = 0
    this.playState = 'running'
    this.finished = new Promise((resolveFinished) => { this.resolveFinished = resolveFinished })
  }
  play() { if (this.playState !== 'idle') this.playState = 'running' }
  pause() { if (this.playState === 'running') this.playState = 'paused' }
  cancel() { if (this.playState === 'idle') return; this.playState = 'idle'; this.resolveFinished() }
  finish() { if (this.playState === 'idle') return; this.playState = 'finished'; this.resolveFinished() }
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
globalThis.innerHeight = 1000
globalThis.localStorage = { getItem: () => null, setItem() {} }
globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
globalThis.requestAnimationFrame = () => 1
globalThis.cancelAnimationFrame = () => {}
globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
globalThis.MutationObserver = class { observe() {} disconnect() {} takeRecords() { return [] } }
globalThis.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} }
globalThis.Element = FakeElement
globalThis.HTMLElement = FakeElement
globalThis.Node = class {}
globalThis.CSS = { highlights: new Map() }
globalThis.getComputedStyle = () => ({ getPropertyValue: () => '', setProperty() {} })
globalThis.__DSH_CHAT_SMOOTH_PREFS__ = { prefs: () => ({}), subscribe: () => () => {}, reduced: () => false }

// Driver for the player's seam timer; no real waiting or frame callbacks.
const timers = new Map()
let nextTimer = 1
globalThis.setTimeout = (callback, delay) => {
  const id = nextTimer++
  timers.set(id, { callback, delay })
  return id
}
globalThis.clearTimeout = (id) => { timers.delete(id) }
const runTimer = (id) => {
  const timer = timers.get(id)
  if (timer === undefined) throw new Error('check-rc5: missing timer ' + id)
  timers.delete(id)
  timer.callback()
}
const flush = () => new Promise(resolveFlush => setImmediate(resolveFlush))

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

// --- rc.5 pwsh execution accepts an omitted description -----------------------
{
  const call = startedCall('pwsh', { command: 'Get-ChildItem\n  -Force' })
  check('rc.5 pwsh without description reads the first command line as its detail',
    vendor.callDescription(call) === 'Get-ChildItem', String(vendor.callDescription(call)))
  const snapshot = snapshotFor(call)
  const turn = snapshot.timeline.turns.get(1)
  const choice = vendor.activityChoice(snapshot, turn, true)
  check('rc.5 a running pwsh call selects the code loader state', choice.state === 'code', JSON.stringify(choice))
  check('rc.5 precise waiting words keep the command text and call detail',
    choice.words !== null && choice.words.key === null && choice.words.text === 'Get-ChildItem' && choice.words.aboutCall === 'detail',
    JSON.stringify(choice.words))
  const simple = vendor.activityChoice(snapshot, turn, false)
  check('rc.5 simple waiting words stay generic while the state remains code',
    simple.state === 'code' && simple.words !== null && simple.words.key === 'chatWaitTools', JSON.stringify(simple))
  check('activityWords returns the same wording as activityChoice',
    JSON.stringify(vendor.activityWords(snapshot, turn, true)) === JSON.stringify(choice.words))
}
{
  const call = startedCall('pwsh', { command: 'Get-ChildItem', description: 'List files' })
  check('rc.5 a supplied pwsh description still wins over the command',
    vendor.callDescription(call) === 'List files', String(vendor.callDescription(call)))
}
{
  const preparing = startedCall('pwsh', { command: 'Get-ChildItem' }, 'preparing')
  check('rc.5 a preparing pwsh call is not read early', vendor.callDescription(preparing) === null)
  check('rc.5 a non-shell call without description stays generic',
    vendor.callDescription(startedCall('read', { file_path: 'a.ts' })) === null)
}
{
  for (const [name, args, state] of [
    ['grep', { pattern: 'x' }, 'search'],
    ['web_fetch', { url: 'https://example.test' }, 'read'],
    ['write', { file_path: 'a.ts', content: 'x' }, 'write'],
    ['edit', { file_path: 'a.ts' }, 'code'],
    ['mystery_tool', {}, 'default'],
  ]) {
    const snapshot = snapshotFor(startedCall(name, args))
    const choice = vendor.activityChoice(snapshot, snapshot.timeline.turns.get(1), true)
    check('rc.5 running ' + name + ' maps to the ' + state + ' loader state', choice.state === state, JSON.stringify(choice))
  }
}

// --- corner-dots states, cached WAAPI loop and hub transition -----------------
{
  const states = ['default', 'search', 'write', 'read', 'code', 'think']
  let statesOk = true
  for (const state of states) {
    const poses = vendor.evaluateState(state, 0.25)
    const config = vendor.STATE_CONFIGS[state]
    if (!Array.isArray(poses) || poses.length !== config.dots || poses.some(p => !Number.isFinite(p.cx) || !Number.isFinite(p.cy) || !Number.isFinite(p.rx) || !Number.isFinite(p.ry) || !Number.isFinite(p.opacity))) {
      statesOk = false
      break
    }
  }
  check('all six corner-dots states evaluate finite poses for their dot counts', statesOk)
  check('the corner-dots periods match the rc.5 token scale',
    vendor.STATE_CONFIGS.default.period === 1.3333 && vendor.STATE_CONFIGS.search.period === 0.6667 && vendor.STATE_CONFIGS.think.period === 3.6667)

  const phases = []
  const changed = []
  const container = new FakeElement('div')
  const player = new vendor.CornerDotsPlayer(container, {
    onPhaseChange: (phase) => phases.push(phase),
    onStateChange: (state) => changed.push(state),
  })
  const root = container.children[0]
  const dots = root.children
  check('the player mounts one positioned dot per primitive', root.className === 'dsh-claude-chat-wait-dots' && dots.length === 4 && dots.every(dot => dot.style.width === '0.8333333333333334px' && dot.style.height === '0.8333333333333334px'))
  const loopAnims = dots.map(dot => dot.animations.at(-1))
  check('the default loop is precomputed as compositor keyframes',
    loopAnims.slice(0, 3).every(a => a !== undefined && Array.isArray(a.keyframes) && a.keyframes.length > 24 && a.options.iterations === Infinity && a.options.easing === 'linear' && Math.abs(a.options.duration - 1333.3) < 0.01),
    loopAnims.slice(0, 3).map(a => a?.keyframes?.length).join(','))
  player.setVisible(true)
  check('making the player visible resumes its paused loop', loopAnims.slice(0, 3).every(a => a.playState === 'running'))
  player.setState('search')
  check('a state change queues until the next loop seam', player.getQueuedState() === 'search' && player.getTransitionPhase() === 'loop' && timers.size === 1,
    'queued=' + player.getQueuedState() + ' phase=' + player.getTransitionPhase() + ' timers=' + timers.size)
  const timerId = [...timers.keys()][0]
  runTimer(timerId)
  const outAnims = dots.slice(0, 3).map(dot => dot.animations.at(-1))
  check('the seam starts the hub collapse with the out easing token',
    player.getTransitionPhase() === 'out' && outAnims.every(a => a !== undefined && a.options.easing === 'cubic-bezier(0.645, 0.045, 0.355, 1)'),
    outAnims.map(a => a?.options?.easing).join(','))
  outAnims.forEach(a => a.finish())
  await flush()
  const inAnims = dots.slice(0, 3).map(dot => dot.animations.at(-1))
  check('the hub collapse selects the new state and blooms in with the in easing token',
    player.getState() === 'search' && phases.includes('in') && changed.includes('search') && inAnims.every(a => a.options.easing === 'cubic-bezier(0.215, 0.61, 0.355, 1)'),
    'state=' + player.getState() + ' phase=' + player.getTransitionPhase() + ' phases=' + phases.join(','))
  inAnims.forEach(a => a.finish())
  await flush()
  const searchLoop = dots.slice(0, 3).map(dot => dot.animations.at(-1))
  check('the new state starts its own cached loop after the bloom',
    player.getTransitionPhase() === 'loop' && searchLoop.every(a => a.options.iterations === Infinity && a.options.duration > 0 && a.options.easing === 'linear'),
    'phase=' + player.getTransitionPhase() + ' duration=' + searchLoop[0]?.options?.duration)
  player.destroy()
  check('destroying the player removes its root and cancels its animations',
    root.parentElement === null && searchLoop.every(a => a.playState === 'idle'))

  const staticContainer = new FakeElement('div')
  const staticPlayer = new vendor.CornerDotsPlayer(staticContainer, { state: 'write', animated: false })
  staticPlayer.setState('think')
  const staticDots = staticContainer.children[0].children
  check('reduced motion mounts a static pose and switches state without animations',
    staticPlayer.getState() === 'think' && staticDots.every(dot => dot.animations.length === 0))
  staticPlayer.destroy()
}
check('the vendored sheet uses corner-dots and removes the old lane markup',
  vendorArtifact.includes('dsh-claude-chat-wait-dots') && !vendorArtifact.includes('dsh-claude-chat-wait-lane') && vendorArtifact.includes('--dsh-claude-period-dot-think'))
check('the waiting loader shows under the plugin body mark without a theme brand attribute',
  vendorArtifact.includes('body[data-dsh-motion-smooth] .dsh-claude-chat-wait-loader') && !vendorArtifact.includes('data-dsh-claude-brand'))
check('the corner-dots player carries the MIT license file', await readFile(resolve(here, '..', 'vendor', 'src', 'features', 'chat-wait', 'LICENSE-corner-dots'), 'utf8').then(text => text.includes('Copyright (c) 2026 SentaCraft')))

// --- chat-follow measures the full composer stack (rc.5 host shape) -----------
{
  const column = new FakeElement('div')
  const frame = new FakeElement('div')
  const root = new FakeElement('div')
  const outside = new FakeElement('div')
  const button = new FakeElement('button')
  outside.appendChild(button)
  frame.appendChild(column)
  root.appendChild(frame)
  root.nextElementSibling = outside
  const scroller = new FakeElement('div')
  scroller.rect = { left: 100, top: 100, width: 800, height: 600, right: 900, bottom: 700 }
  const stack = new FakeElement('div')
  stack.setAttribute('data-composer-seat', '')
  stack.rect = { left: 200, top: 480, width: 600, height: 200, right: 800, bottom: 680 }
  const card = new FakeElement('div')
  card.setAttribute('data-composer-card', '')
  card.rect = { left: 200, top: 600, width: 600, height: 80, right: 800, bottom: 680 }
  stack.appendChild(card)
  scroller.appendChild(stack)
  document.querySelector = (selector) => {
    if (selector === '[data-chat-flow]') return column
    if (selector === '[data-conversation-scroll]') return scroller
    return null
  }
  const placement = vendor.readFollowTail([card])
  check('chat-follow exposes the full composer stack it observed', placement !== null && placement.stack === stack)
  check('the back-to-end button clears dock cards above the input card', placement !== null && placement.bottom === '532px' && placement.left === '500px',
    placement === null ? 'null' : placement.left + ' / ' + placement.bottom)
}

// --- host manifest and rc.5 compatibility ------------------------------------
check('the package admits rc.5 while keeping rc.3/rc.4 in the 0.3 line',
  /^>=0\.3\.0-alpha\.1 <0\.5\.0$/.test(pkg.engines?.dsh ?? '') && pkg.dsh?.client?.inject?.includes('@deepseek-ai/dsh-api-session-controller'))
check('the client still declares the host packages used by rc.5',
  Array.isArray(pkg.dsh?.client?.inject) && pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-conversation') && pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-chat'))

console.log(failures === 0 ? 'rc.5 contract checks passed' : failures + ' check(s) failed')
process.exit(failures === 0 ? 0 : 1)
