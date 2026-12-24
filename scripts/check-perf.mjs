/**
 * Checks for the surviving helpers and their interaction with motions.
 * Deleted performance modules (long-chat JS pins, session gate, stream trim,
 * CSS defuse, background sleep, sidebar hover guard) are asserted absent.
 */
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const artifact = await readFile(resolve(here, '..', 'client.js'), 'utf8')

// ---------------------------------------------------------------------------
// A small DOM: enough of Element / querySelector / computed style for the
// selectors this bundle actually reads. Not a browser, but the engine runs for
// real against it, including its batch measurements and ResizeObserver path.
// ---------------------------------------------------------------------------

function parseSelector(selector) {
  const groups = []
  let buf = ''
  let depth = 0
  let quote = null
  for (const ch of selector) {
    if (quote !== null) {
      buf += ch
      if (ch === quote) quote = null
      continue
    }
    if (ch === '"' || ch === "'") { quote = ch; buf += ch; continue }
    if (ch === '[') depth += 1
    if (ch === ']') depth -= 1
    if (ch === ',' && depth === 0) { groups.push(buf); buf = ''; continue }
    buf += ch
  }
  if (buf.trim() !== '') groups.push(buf)
  return groups.map(parseComplex)
}

function parseComplex(text) {
  const steps = []
  let buf = ''
  let depth = 0
  let quote = null
  let comb = ' '
  const push = () => {
    if (buf.trim() === '') return
    steps.push({ part: buf.trim(), comb })
    buf = ''
    comb = ' '
  }
  for (const ch of text.trim()) {
    if (quote !== null) {
      buf += ch
      if (ch === quote) quote = null
      continue
    }
    if (ch === '"' || ch === "'") { quote = ch; buf += ch; continue }
    if (ch === '[') depth += 1
    if (ch === ']') depth -= 1
    if (depth === 0 && ch === '>') { push(); comb = '>'; continue }
    if (depth === 0 && (ch === ' ' || ch === '\t' || ch === '\n')) { push(); continue }
    buf += ch
  }
  push()
  return steps
}

function matchSimple(el, part) {
  if (el === null || el.nodeType !== 1) return false
  let rest = part.trim()
  if (rest === '*') return true
  const tag = /^[a-zA-Z][\w-]*/.exec(rest)
  if (tag !== null) {
    if (el.tagName !== tag[0].toUpperCase()) return false
    rest = rest.slice(tag[0].length)
  }
  while (rest.length > 0) {
    if (rest[0] === '.') {
      const m = /^\.([\w-]+)/.exec(rest)
      if (m === null) return false
      const classes = (el.className || '').split(/\s+/)
      if (!classes.includes(m[1])) return false
      rest = rest.slice(m[0].length)
      continue
    }
    if (rest[0] === '[') {
      const end = rest.indexOf(']')
      if (end < 0) return false
      const inner = rest.slice(1, end)
      const eq = inner.indexOf('=')
      if (eq < 0) {
        if (!el.hasAttribute(inner.trim())) return false
      } else {
        const name = inner.slice(0, eq).trim()
        let value = inner.slice(eq + 1).trim()
        if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1)
        if (el.getAttribute(name) !== value) return false
      }
      rest = rest.slice(end + 1)
      continue
    }
    return false
  }
  return true
}

function matchesSteps(el, steps) {
  let i = steps.length - 1
  let node = el
  if (i < 0 || !matchSimple(node, steps[i].part)) return false
  while (i > 0) {
    const comb = steps[i].comb
    node = node.parentElement
    if (node === null) return false
    if (comb === '>') {
      i -= 1
      if (!matchSimple(node, steps[i].part)) return false
    } else {
      while (node !== null && !matchSimple(node, steps[i - 1].part)) node = node.parentElement
      if (node === null) return false
      i -= 1
    }
  }
  return true
}

function allDescendants(root) {
  const out = []
  const walk = (node) => {
    for (const child of node.children) {
      out.push(child)
      walk(child)
    }
  }
  walk(root)
  return out
}

function queryAll(root, selector, includeSelf) {
  const groups = parseSelector(selector)
  const nodes = allDescendants(root)
  if (includeSelf && root.nodeType === 1) nodes.unshift(root)
  const out = []
  for (const node of nodes) {
    for (const steps of groups) {
      if (matchesSteps(node, steps)) { out.push(node); break }
    }
  }
  return out
}

function makeStyle() {
  const values = new Map()
  return {
    setProperty(k, v) { values.set(k, String(v)); this[k] = String(v) },
    getPropertyValue(k) { return values.has(k) ? values.get(k) : '' },
    removeProperty(k) { values.delete(k); delete this[k] },
  }
}

function computedFor(el) {
  return {
    display: el.tagName === 'SPAN' ? 'inline' : 'block',
    visibility: 'visible', position: 'static',
    paddingTop: '0px', paddingBottom: '0px', paddingLeft: '0px', paddingRight: '0px',
    borderTopWidth: '0px', borderBottomWidth: '0px', borderLeftWidth: '0px', borderRightWidth: '0px',
    overflowY: 'visible', overflow: 'visible',
  }
}

class FakeElement {
  constructor(tag) {
    this.nodeType = 1
    this.tagName = tag.toUpperCase()
    this.children = []
    this.childNodes = this.children
    this.parentElement = null
    this.attributes = new Map()
    this.style = makeStyle()
    this.isConnected = true
    this.isContentEditable = false
    this.className = ''
    this.computed = null
    this.rect = { left: 0, top: 0, width: 640, height: 0, right: 640, bottom: 0 }
  }
  get offsetHeight() { return this.rect.height }
  get clientWidth() { return this.rect.width }
  get lastElementChild() { return this.children.length === 0 ? null : this.children[this.children.length - 1] }
  get childElementCount() { return this.children.length }
  setRect(height, top, width) {
    this.rect = { left: 0, top: top || 0, width: width || 640, height, right: width || 640, bottom: (top || 0) + height }
    return this
  }
  appendChild(child) {
    if (child.parentElement !== null) child.parentElement.removeChild(child)
    child.parentElement = this
    this.children.push(child)
    const setConnected = (node, value) => { node.isConnected = value; for (const sub of node.children) setConnected(sub, value) }
    setConnected(child, true)
    return child
  }
  removeChild(child) {
    const i = this.children.indexOf(child)
    if (i >= 0) this.children.splice(i, 1)
    child.parentElement = null
    const setConnected = (node, value) => { node.isConnected = value; for (const sub of node.children) setConnected(sub, value) }
    setConnected(child, false)
    return child
  }
  setAttribute(k, v) { this.attributes.set(k, String(v)); if (k === 'class') this.className = String(v) }
  getAttribute(k) { return this.attributes.has(k) ? this.attributes.get(k) : null }
  removeAttribute(k) { this.attributes.delete(k); if (k === 'class') this.className = '' }
  hasAttribute(k) { return this.attributes.has(k) }
  getBoundingClientRect() { return this.rect }
  querySelector(sel) { return queryAll(this, sel, false)[0] || null }
  querySelectorAll(sel) { return queryAll(this, sel, false) }
  matches(sel) { return parseSelector(sel).some((steps) => matchesSteps(this, steps)) }
  closest(sel) {
    let node = this
    while (node !== null) {
      if (node.matches(sel)) return node
      node = node.parentElement
    }
    return null
  }
  contains(node) {
    let p = node
    while (p !== null) { if (p === this) return true; p = p.parentElement }
    return false
  }
  addEventListener() {}
  removeEventListener() {}
  remove() { if (this.parentElement !== null) this.parentElement.removeChild(this) }
}

const html = new FakeElement('html')
const head = new FakeElement('head')
const body = new FakeElement('body')
html.appendChild(head)
html.appendChild(body)
const documentListeners = new Map()
const document = {
  documentElement: html, head, body, hidden: false,
  querySelector(sel) { return queryAll(html, sel, true)[0] || null },
  querySelectorAll(sel) { return queryAll(html, sel, false) },
  getElementById(id) { return queryAll(html, '#' + id, true)[0] || allDescendants(html).find((node) => node.id === id) || null },
  createElement(tag) { return new FakeElement(tag) },
  addEventListener(type, fn) {
    let set = documentListeners.get(type)
    if (set === undefined) { set = new Set(); documentListeners.set(type, set) }
    set.add(fn)
  },
  removeEventListener(type, fn) {
    const set = documentListeners.get(type)
    if (set !== undefined) set.delete(fn)
  },
}
/** Deliver one document event to the listeners this harness captured. */
const fireDocument = (type) => {
  const set = documentListeners.get(type)
  if (set === undefined) return
  for (const fn of Array.from(set)) fn({ type })
}

const storage = new Map()
const localStorage = {
  getItem(k) { return storage.has(k) ? storage.get(k) : null },
  setItem(k, v) { storage.set(k, String(v)) },
  removeItem(k) { storage.delete(k) },
}

globalThis.window = globalThis
globalThis.document = document
globalThis.localStorage = localStorage
globalThis.innerHeight = 800
globalThis.getComputedStyle = (el) => el.computed || (el.computed = computedFor(el))
globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
globalThis.requestAnimationFrame = (fn) => setTimeout(() => fn(performance.now()), 0)
globalThis.cancelAnimationFrame = (id) => clearTimeout(id)
globalThis.requestIdleCallback = (fn) => setTimeout(() => fn({ timeRemaining: () => 5 }), 0)
globalThis.cancelIdleCallback = (id) => clearTimeout(id)
globalThis.Element = FakeElement
globalThis.HTMLElement = FakeElement
globalThis.Text = class {}
globalThis.Node = class {}
globalThis.CSSAnimation = class {}
globalThis.addEventListener = () => {}
globalThis.removeEventListener = () => {}
globalThis.__mos = []
globalThis.MutationObserver = class {
  constructor(callback) { this.callback = callback; globalThis.__mos.push(this) }
  observe() {}
  disconnect() {}
  takeRecords() { return [] }
}
/** Deliver one synthetic MutationRecord to every observer the bundle created. */
const fireMutation = (record) => {
  for (const observer of globalThis.__mos) {
    try { observer.callback([record], observer) } catch { /* one stale observer must not stop the delivery */ }
  }
}
globalThis.__ros = []
globalThis.ResizeObserver = class {
  constructor(cb) { this.cb = cb; this.targets = new Set(); globalThis.__ros.push(this) }
  observe(t) { this.targets.add(t) }
  unobserve(t) { this.targets.delete(t) }
  disconnect() { this.targets.clear() }
}

let factory = null
globalThis.window.__ModuleLoader__ = { load(spec) { factory = spec.factory } }

const fakeReact = {
  createElement: (type, props) => ({ type, props }),
  useState: (initial) => [initial, () => {}],
  useEffect() {},
  useLayoutEffect() {},
  useRef: (v) => ({ current: v }),
  memo: (fn) => fn,
}
const requireStub = (name) => {
  if (name === 'react') return fakeReact
  throw new Error('check-perf: unexpected require ' + name)
}
const marker = "    return {\n      inject: ['slots'],"
const expose = artifact.replace(marker, "    globalThis.__PERF__ = { mountMarkdownTheme, markMarkdownTables, STYLES, MD_THEME, createLazyMedia, createClaudeFonts, CLAUDE_FONT_CSS, claudeOptionalFontRules, createAntigravityComposer, AG_COMPOSER_CSS, createFoldGlide, takeFreshEcho, DOM };\n" + marker)
if (!expose.includes('__PERF__')) throw new Error('check-perf: the artifact shape changed')
new Function('window', 'document', 'localStorage', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback', 'ResizeObserver', 'MutationObserver', 'Element', 'HTMLElement', 'Text', 'Node', 'CSSAnimation', 'getComputedStyle', expose)(
  globalThis.window, document, localStorage, globalThis.matchMedia, globalThis.requestAnimationFrame, globalThis.cancelAnimationFrame, globalThis.requestIdleCallback, globalThis.cancelIdleCallback, globalThis.ResizeObserver, globalThis.MutationObserver, globalThis.Element, globalThis.HTMLElement, globalThis.Text, globalThis.Node, globalThis.CSSAnimation, globalThis.getComputedStyle,
)
factory(requireStub)
const perf = globalThis.__PERF__
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let failures = 0
const check = (label, ok, detail = '') => {
  console.log((ok ? 'ok   ' : 'FAIL ') + label + (detail === '' ? '' : ' :: ' + detail))
  if (!ok) failures += 1
}

function clearBody() {
  while (body.children.length > 0) body.removeChild(body.children[0])
}

// Pure-CSS long-chat render saving: one body mark, browser-remembered sizes, no JS pins or observers
check('long-chat CSS skips off-screen turns and step groups behind the longChatRender mark',
  perf.STYLES.includes('body[data-dsh-motion-smooth][' + 'data-dsh-motion-render-perf' + '] [data-chat-turn]:not([hidden])')
  && perf.STYLES.includes('body[data-dsh-motion-smooth][' + 'data-dsh-motion-render-perf' + '] [data-step-process]:not([hidden])'))
check('long-chat CSS uses browser-remembered auto intrinsic sizes',
  perf.STYLES.includes('contain-intrinsic-block-size: auto 120px') && perf.STYLES.includes('contain-intrinsic-block-size: auto 48px'))
check('long-chat CSS leaves no JS row/chunk pin selectors', !perf.STYLES.includes('[data-dsh-motion-row]') && !perf.STYLES.includes('[data-dsh-motion-chunk]'))
check('background-parking rules and dead trajectory rule are removed', !perf.STYLES.includes('data-dsh-motion-parked') && !perf.STYLES.includes('data-dsh-motion-traj-static'))
check('the table theme never uses :has()', !perf.MD_THEME.includes(':has('))
check('the table theme uses the JS-maintained thead marker unconditionally', perf.MD_THEME.includes('table[data-dsh-motion-has-thead]') && !perf.MD_THEME.includes('data-dsh-motion-render-perf'))
{
  clearBody()
  const col = new FakeElement('div'); col.setAttribute('data-chat-flow', '')
  const table = new FakeElement('table'); const thead = new FakeElement('thead'); table.appendChild(thead)
  const bare = new FakeElement('table')
  col.appendChild(table); col.appendChild(bare); body.appendChild(col)
  perf.markMarkdownTables()
  check('a table with thead gets the marker', table.hasAttribute('data-dsh-motion-has-thead'))
  check('a table without thead does not', !bare.hasAttribute('data-dsh-motion-has-thead'))
}
check('the composer uses contain: style only', perf.STYLES.includes('[data-composer-card]') && perf.STYLES.includes('contain: style'))
check('the stylesheet has no :has() left', !perf.STYLES.includes(':has('))
check('a DSH settings section is registered for this plugin', artifact.includes("id: 'dsh-chat-smooth'") && artifact.includes('label: () => label'))

{
  clearBody()
  document.hidden = false
  const flow = new FakeElement('div'); flow.setAttribute('data-chat-flow', '')
  const img = new FakeElement('img')
  const eager = new FakeElement('img'); eager.setAttribute('loading', 'eager'); eager.setAttribute('decoding', 'sync')
  const video = new FakeElement('video'); video.paused = true; video.pauseCalls = 0; video.pause = function () { this.pauseCalls += 1; this.paused = true }
  const outside = new FakeElement('img')
  flow.appendChild(img); flow.appendChild(eager); flow.appendChild(video)
  body.appendChild(flow); body.appendChild(outside)
  const stopMedia = perf.createLazyMedia()
  check('a chat image gains loading=lazy', img.getAttribute('loading') === 'lazy', String(img.getAttribute('loading')))
  check('a chat image gains decoding=async', img.getAttribute('decoding') === 'async', String(img.getAttribute('decoding')))
  check('a chat video prefetches metadata only', video.getAttribute('preload') === 'metadata', String(video.getAttribute('preload')))
  check('host-set eager/sync attributes are left alone', eager.getAttribute('loading') === 'eager' && eager.getAttribute('decoding') === 'sync' && !eager.hasAttribute('data-dsh-motion-lazy-media'))
  check('images outside the chat flow are not touched', outside.getAttribute('loading') === null)
  video.paused = false
  document.hidden = true
  fireDocument('visibilitychange')
  check('hiding the page pauses the chat video', video.paused === true && video.pauseCalls === 1, 'paused=' + video.paused + ' calls=' + video.pauseCalls)
  document.hidden = false
  fireDocument('visibilitychange')
  stopMedia()
  check('media teardown restores every written attribute exactly', img.getAttribute('loading') === null && img.getAttribute('decoding') === null && video.getAttribute('preload') === null && img.getAttribute('data-dsh-motion-lazy-media') === null)
  check('media teardown keeps the host-set attributes', eager.getAttribute('loading') === 'eager' && eager.getAttribute('decoding') === 'sync')
  check('media teardown removes the visibility listener', (documentListeners.get('visibilitychange') ?? new Set()).size === 0, String((documentListeners.get('visibilitychange') ?? new Set()).size))
  outside.remove()
}
// lazyMedia non-destructive restore, WeakMap lifetime and media-only scheduling
{
  clearBody()
  document.hidden = false
  const flow = new FakeElement('div'); flow.setAttribute('data-chat-flow', '')
  const img = new FakeElement('img')
  const vid = new FakeElement('video')
  const untouched = new FakeElement('img'); untouched.setAttribute('loading', 'lazy'); untouched.setAttribute('decoding', 'sync')
  flow.appendChild(img); flow.appendChild(vid); flow.appendChild(untouched); body.appendChild(flow)
  const stopMedia = perf.createLazyMedia()
  // Host later changes loading to eager and video preload to none on its own:
  img.setAttribute('loading', 'eager')
  vid.setAttribute('preload', 'none')
  stopMedia()
  check('teardown does not overwrite a host change made after our write', img.getAttribute('loading') === 'eager' && vid.getAttribute('preload') === 'none', img.getAttribute('loading') + '/' + vid.getAttribute('preload'))
  check('teardown still restores attributes the host left untouched', img.getAttribute('decoding') === null && img.hasAttribute('data-dsh-motion-lazy-media') === false && vid.hasAttribute('data-dsh-motion-lazy-media') === false)
  // Detached media is not swept and does not throw on a second start/stop:
  const detached = new FakeElement('img')
  flow.appendChild(detached)
  const stopMedia2 = perf.createLazyMedia()
  detached.remove()
  stopMedia2()
  check('detached media is left alone at teardown and keeps no marker', detached.getAttribute('loading') === 'lazy')
  // Text-only childList additions must NOT schedule a whole-chat media query:
  const origQueryAll = document.querySelectorAll
  let mediaQueries = 0
  document.querySelectorAll = (sel) => { if (typeof sel === 'string' && sel.includes('video')) mediaQueries += 1; return origQueryAll(sel) }
  try {
    const stopScan = perf.createLazyMedia()
    mediaQueries = 0 // ignore the initial install scan
    const span = new FakeElement('span')
    fireMutation({ type: 'childList', target: flow, addedNodes: [span], removedNodes: [] })
    await sleep(700)
    check('text-only childList mutations trigger no full-chat media query', mediaQueries === 0, 'mediaQueries=' + mediaQueries)
    const wrap = new FakeElement('div'); const lateImg = new FakeElement('img'); wrap.appendChild(lateImg)
    flow.appendChild(wrap)
    fireMutation({ type: 'childList', target: flow, addedNodes: [wrap], removedNodes: [] })
    await sleep(700)
    check('an added subtree containing an image is scanned and configured', lateImg.getAttribute('loading') === 'lazy', 'loading=' + lateImg.getAttribute('loading'))
    stopScan()
  } finally {
    document.querySelectorAll = origQueryAll
  }
  // takeFreshEcho with a matcher leaves non-matching echoes available
  clearBody()
  const col = new FakeElement('div'); col.setAttribute('data-chat-flow', '')
  const e1 = new FakeElement('div'); e1.setAttribute('data-submission-echo', ''); e1.textContent = '第一条消息'
  const e2 = new FakeElement('div'); e2.setAttribute('data-submission-echo', ''); e2.textContent = '第二条消息'
  col.appendChild(e1); col.appendChild(e2); body.appendChild(col)
  const handled = new WeakSet()
  const picked = perf.takeFreshEcho(handled, (el) => el.textContent === '第二条消息')
  const missing = perf.takeFreshEcho(handled, (el) => el.textContent === '第三条消息')
  check('takeFreshEcho matcher picks the matching echo and does not consume on a miss', picked === e2 && missing === null && !handled.has(e1), JSON.stringify({ e2: picked === e2, missing, e1Handled: handled.has(e1) }))
}

// ---------------------------------------------------------------------------
// Global Claude typeface: shipped OFL faces, stacks and optional drop-point rules
// ---------------------------------------------------------------------------
{
  check('Claude font CSS declares the Latin and Cyrillic look-alikes',
    ['InterVariable.woff2','InterCyrillicVariable.woff2','NotoSerifVariable.woff2','NotoSerifCyrillicVariable.woff2','JetBrainsMonoVariable.woff2','JetBrainsMonoItalicVariable.woff2'].every((file) => perf.CLAUDE_FONT_CSS.includes(file)))
  check('Claude font CSS carries the UI, prose and code stacks',
    perf.CLAUDE_FONT_CSS.includes('--dsw-font-family:') && perf.CLAUDE_FONT_CSS.includes('Claude Style Inter') && perf.CLAUDE_FONT_CSS.includes('--dsh-claude-font-prose:') && perf.CLAUDE_FONT_CSS.includes('Claude Style Noto Serif') && perf.CLAUDE_FONT_CSS.includes('--ds-font-family-code:') && perf.CLAUDE_FONT_CSS.includes('Anthropic Mono Web'))
  check('Claude font CSS applies the prose stack to host markdown roots',
    perf.CLAUDE_FONT_CSS.includes('[class$="_markdown"]') && perf.CLAUDE_FONT_CSS.includes('var(--dsh-claude-font-prose)'))
  const optionalRules = perf.claudeOptionalFontRules(['AnthropicSansWebText.ttf'])
  check('optional Anthropic faces are declared only when the host reports them',
    optionalRules.includes("font-family: 'Anthropic Sans Web Text'") && optionalRules.includes('AnthropicSansWebText.ttf') && !optionalRules.includes('Anthropic Serif Web Text'))
  check('no optional face produces no font-face rule', perf.claudeOptionalFontRules([]) === '')
  const realFetch = globalThis.fetch
  globalThis.fetch = undefined
  const stopFont = perf.createClaudeFonts()
  const style = document.getElementById('dsh-chat-smooth-claude-fonts')
  check('Claude font helper mounts the base stylesheet and body mark', style !== null && style.textContent.includes('Claude Style Inter') && document.body.hasAttribute('data-dsh-motion-claude-font'))
  stopFont()
  check('Claude font helper removes its stylesheet and body mark on teardown', document.getElementById('dsh-chat-smooth-claude-fonts') === null && !document.body.hasAttribute('data-dsh-motion-claude-font'))
  globalThis.fetch = realFetch
}

// ---------------------------------------------------------------------------
// Antigravity composer skin: embedded geometry, DSH theme tokens and scoping
// ---------------------------------------------------------------------------
{
  const css = perf.AG_COMPOSER_CSS
  check('Antigravity composer CSS maps surfaces, borders and shadows to DSH tokens',
    css.includes('var(--dsw-specific-input-major)') && css.includes('var(--dsw-alias-border-l2') && css.includes('var(--dsw-alias-border-l3')
      && css.includes('var(--dsw-alias-bg-layer-1') && css.includes('var(--dsw-elevation-soft') && css.includes('var(--dsw-focus-ring-color'),
    'surface/border/shadow tokens')
  check('Antigravity composer CSS maps buttons and focus states to DSH semantic tokens',
    css.includes('var(--dsw-alias-button-contrast-fill') && css.includes('var(--dsw-alias-label-primary-inverted')
      && css.includes('var(--dsw-alias-button-floating-fill') && css.includes('var(--dsw-alias-state-error-primary')
      && css.includes('var(--dsw-alias-interactive-bg-hover-solid'),
    'button/error/interaction tokens')
  check('Antigravity composer CSS does not carry the source theme palette selectors',
    !css.includes('data-ag-theme') && !/#[0-9a-fA-F]{3,8}\b/.test(css) && !/rgba?\(/.test(css) && !css.includes('background: #'),
    'fixed palette check')
  check('Antigravity composer CSS targets the host composer geometry',
    css.includes('[data-composer-card]') && css.includes("[class*='_composerHero']")
      && css.includes("data-slot='conversation.input.attachments'") && css.includes("data-slot='conversation.input.permission'")
      && css.includes("button[class*='_primary']"),
    'host hooks')
  check('Antigravity composer CSS leaves model-menu width to the host',
    !css.includes('min-width: min(300px') && !css.includes('max-width: min(420px') && !css.includes('width: min(300px') && !css.includes('width: fit-content'),
    'the 240px host settings menu must stay inside the conversation column')
  const anchorRuleStart = css.lastIndexOf('body[data-dsh-motion-smooth][data-dsh-motion-ag-composer]', css.indexOf('left: max(12px, anchor(left));'))
  const anchorSelector = anchorRuleStart < 0 ? '' : css.slice(anchorRuleStart, css.indexOf('{', anchorRuleStart))
  check('Antigravity composer CSS anchors root, model and effort panes to one trigger edge',
    anchorRuleStart >= 0 && anchorSelector.includes('[data-model-menu]') && !anchorSelector.includes('_settingsMenu')
      && css.includes('justify-self: safe start;'),
    'same left edge and bottom anchor for every pane')
  check('Antigravity composer CSS stays scoped to the plugin body marks',
    css.includes('body[data-dsh-motion-smooth][data-dsh-motion-ag-composer]')
      && css.includes(":not([data-conversation-variant='embedded'] *)"),
    'scope check')
  const stopComposer = perf.createAntigravityComposer()
  const style = document.getElementById('dsh-chat-smooth-ag-composer')
  check('Antigravity composer helper mounts its stylesheet and body mark',
    style !== null && style.textContent.includes('--ag-send-arrow-mask') && document.body.hasAttribute('data-dsh-motion-ag-composer'))
  stopComposer()
  check('Antigravity composer helper removes its stylesheet and body mark on teardown',
    document.getElementById('dsh-chat-smooth-ag-composer') === null && !document.body.hasAttribute('data-dsh-motion-ag-composer'))
}

// ---------------------------------------------------------------------------
// Ripple glyph background: vendored field, theme tokens and frosted veil
// ---------------------------------------------------------------------------
{
  const vendorBundle = await readFile(resolve(here, '..', 'vendor', 'bundle.js'), 'utf8')
  check('Ripple stylesheet maps ink, wave and code face onto host theme tokens',
    vendorBundle.includes('--dsh-motion-ripple-ink: var(--dsw-alias-label-secondary)')
      && vendorBundle.includes('--dsh-motion-ripple-wave: var(--dsw-alias-link')
      && vendorBundle.includes('--dsh-motion-ripple-font: var(--dsh-claude-font-code'),
    'theme token mapping')
  check('Ripple stylesheet keeps the frosted veil between glyphs and content',
    vendorBundle.includes('backdrop-filter: blur(3px)') && vendorBundle.includes('-webkit-backdrop-filter: blur(3px)')
      && vendorBundle.includes('color-mix(in srgb, var(--dsw-alias-bg-base) 20%, transparent)')
      && vendorBundle.includes('z-index: -2') && vendorBundle.includes('z-index: -1')
      && vendorBundle.includes('pointer-events: none'),
    'blur layer layering')
  check('Ripple surface is scoped to the plugin body mark and the vendor exports its installer',
    vendorBundle.includes('body[data-dsh-motion-smooth] [data-dsh-motion-ripple]')
      && vendorBundle.includes('installRipple'),
    'scope and export')
}

// ---------------------------------------------------------------------------
// Fold glide: host column scope vs row-level motion, easing, reverse during opening
// ---------------------------------------------------------------------------
{
  clearBody()
  const scroller = new FakeElement('div')
  scroller.setAttribute('data-conversation-scroll', '')
  body.appendChild(scroller)
  const flow = new FakeElement('div')
  flow.setAttribute('data-chat-flow', '')
  flow.setAttribute('data-chat-motion', '')
  scroller.appendChild(flow)
  let animations = []
  const animateOn = (element) => {
    element.animate = (keyframes, options) => {
      const animation = {
        target: element, keyframes, options, currentTime: 0, playState: 'running', onfinish: null,
        cancel() { if (this.playState !== 'cancelled') this.playState = 'cancelled' },
      }
      animations.push(animation)
      return animation
    }
  }
  const finishAnimation = (animation) => {
    if (animation.playState !== 'running') return
    animation.currentTime = animation.options.duration
    animation.playState = 'finished'
    if (animation.onfinish !== null) animation.onfinish()
  }
  const root = new FakeElement('div')
  root.setRect(25, 0, 640)
  const header = new FakeElement('div')
  header.setAttribute('data-disclosure-header', '')
  const control = new FakeElement('div')
  control.setAttribute('data-disclosure-row', '')
  control.setAttribute('data-expandable', 'true')
  control.setAttribute('aria-expanded', 'false')
  header.appendChild(control)
  root.appendChild(header)
  flow.appendChild(root)
  let open = false
  let bodyEl = null
  const bodyHeight = 300
  const toggle = () => {
    open = !open
    control.setAttribute('aria-expanded', String(open))
    if (open) {
      bodyEl = new FakeElement('div')
      bodyEl.getBoundingClientRect = () => {
        let height = bodyHeight
        const running = animations.filter((a) => a.target === bodyEl && a.playState === 'running').pop()
        if (running !== undefined) {
          const from = parseFloat(running.keyframes[0].height)
          const to = parseFloat(running.keyframes[running.keyframes.length - 1].height)
          const progress = Math.min(1, Math.max(0, running.currentTime / running.options.duration))
          height = from + (to - from) * progress
        }
        return { left: 0, top: 0, width: 640, height, right: 640, bottom: height }
      }
      animateOn(bodyEl)
      root.appendChild(bodyEl)
      fireMutation({ type: 'childList', target: root, addedNodes: [bodyEl], removedNodes: [] })
    } else if (bodyEl !== null) {
      const gone = bodyEl
      root.removeChild(gone)
      bodyEl = null
      fireMutation({ type: 'childList', target: root, addedNodes: [], removedNodes: [gone] })
    }
  }
  control.click = toggle
  const clickControl = (target) => {
    const event = { target, defaultPrevented: false, stopped: false, preventDefault() { this.defaultPrevented = true }, stopPropagation() { this.stopped = true } }
    for (const listener of Array.from(documentListeners.get('click') ?? [])) listener(event)
    if (!event.defaultPrevented) target.click()
    return event
  }
  const stopFold = perf.createFoldGlide({})
  clickControl(control)
  check('fold glide runs for a disclosure inside the host column scope with travel-scaled ease-out', animations.length === 1 && animations[0].options.easing === 'ease-out', JSON.stringify(animations.map((a) => a.options.easing)))
  check('a rolling disclosure suspends native scroll anchoring on the transcript scroller', scroller.hasAttribute('data-dsh-motion-fold-rolling') && perf.STYLES.includes('[data-dsh-motion-fold-rolling]') && perf.STYLES.includes('overflow-anchor: none'), 'hold=' + scroller.hasAttribute('data-dsh-motion-fold-rolling'))
  check('opening animates from the collapsed height to the mounted body', animations[0].keyframes[0].height === '0px' && animations[0].keyframes[animations[0].keyframes.length - 1].height === '300px', JSON.stringify(animations[0]?.keyframes))
  finishAnimation(animations[0])
  check('finished opening restores the clip and leaves no rolling mark', bodyEl !== null && !bodyEl.hasAttribute('data-dsh-motion-rolling') && bodyEl.style.overflow !== 'hidden')
  check('the opening roll releases scroll anchoring when it finishes', !scroller.hasAttribute('data-dsh-motion-fold-rolling'))
  clickControl(control)
  check('closing roll uses travel-scaled ease-out and holds its floor', animations.length === 2 && animations[1].options.easing === 'ease-out' && animations[1].options.fill === 'forwards', JSON.stringify(animations[1]?.options))
  check('the closing roll suspends scroll anchoring until the body is handed back', scroller.hasAttribute('data-dsh-motion-fold-rolling'), 'hold=' + scroller.hasAttribute('data-dsh-motion-fold-rolling'))
  finishAnimation(animations[1])
  check('closing replays the host press and cancels the held animation after removal', open === false && bodyEl === null && animations[1].playState === 'cancelled', 'open=' + open + ' state=' + (animations[1]?.playState))
  check('the closed fold releases the transcript scroll hold', !scroller.hasAttribute('data-dsh-motion-fold-rolling'))
  root.setAttribute('data-chat-motion', 'collapse')
  const beforeHost = animations.length
  clickControl(control)
  check('a row the host is collapsing is left to the host', animations.length === beforeHost && open === true, 'anims=' + animations.length)
  clickControl(control)
  root.removeAttribute('data-chat-motion')
  control.setAttribute('aria-haspopup', 'menu')
  const beforePopup = animations.length
  clickControl(control)
  check('a popup control opens no fold glide', animations.length === beforePopup && open === true, 'anims=' + animations.length)
  clickControl(control)
  control.removeAttribute('aria-haspopup')
  animations = []
  clickControl(control)
  const opening = animations[0]
  opening.currentTime = 40
  clickControl(control)
  check('a press during opening starts a second roll without cancelling the opening', opening.playState === 'running' && animations.length === 2 && animations[1].playState === 'running', 'states=' + animations.map((a) => a.playState).join(','))
  check('the reverse roll starts from the painted height, not the full body', animations[1].keyframes[0].height === '100px', JSON.stringify(animations[1].keyframes))
  finishAnimation(animations[1])
  check('the reversed fold removes the body and clears its rolling clip', open === false && bodyEl === null && !animations[1].target.hasAttribute('data-dsh-motion-rolling'))

  const group = new FakeElement('div')
  group.setAttribute('data-step-process', '')
  const groupHeader = new FakeElement('div')
  const groupControl = new FakeElement('div')
  groupControl.setAttribute('data-disclosure-row', '')
  groupControl.setAttribute('data-expandable', 'true')
  groupControl.setAttribute('aria-expanded', 'false')
  groupControl.setAttribute('aria-controls', 'fold-group-body')
  const groupBody = new FakeElement('div')
  groupBody.id = 'fold-group-body'
  groupBody.setAttribute('data-step-process-body', '')
  groupBody.setAttribute('hidden', '')
  groupHeader.appendChild(groupControl)
  group.appendChild(groupHeader)
  group.appendChild(groupBody)
  flow.appendChild(group)
  let groupOpen = false
  groupControl.click = () => {
    groupOpen = !groupOpen
    groupControl.setAttribute('aria-expanded', String(groupOpen))
    if (groupOpen) groupBody.removeAttribute('hidden')
    else groupBody.setAttribute('hidden', '')
  }
  const beforeGroup = animations.length
  clickControl(groupControl)
  check('a process group inside the host column scope is left to the host batch', animations.length === beforeGroup && groupOpen === true && !groupBody.hasAttribute('hidden'), 'anims=' + animations.length)
  stopFold()
}

// Fold teardown mid-roll: cancels animations, restores clip/overflow/marks, never clicks late
{
  clearBody()
  const flow = new FakeElement('div'); flow.setAttribute('data-chat-flow', ''); body.appendChild(flow)
  const root = new FakeElement('div'); root.setRect(25, 0, 640)
  const header = new FakeElement('div'); header.setAttribute('data-disclosure-header', '')
  const control = new FakeElement('div'); control.setAttribute('data-disclosure-row', ''); control.setAttribute('data-expandable', 'true'); control.setAttribute('aria-expanded', 'true')
  header.appendChild(control); root.appendChild(header); flow.appendChild(root)
  const bodyEl = new FakeElement('div'); bodyEl.setRect(300, 0, 640); bodyEl.style.overflow = 'auto'; bodyEl.style.boxSizing = 'content-box'; root.appendChild(bodyEl)
  const anims = []
  bodyEl.animate = (keyframes, options) => {
    const a = { target: bodyEl, keyframes, options, currentTime: 0, playState: 'running', onfinish: null, cancel() { this.playState = 'cancelled' } }
    anims.push(a); return a
  }
  let hostClicks = 0
  control.click = () => { hostClicks += 1 }
  const tUi = {}
  const stopFoldT = perf.createFoldGlide(tUi)
  const ev = { target: control, defaultPrevented: false, stopped: false, preventDefault() { this.defaultPrevented = true }, stopPropagation() { this.stopped = true } }
  for (const listener of Array.from(documentListeners.get('click') ?? [])) listener(ev)
  check('fold teardown setup entered a closing roll', anims.length === 1 && bodyEl.getAttribute('data-dsh-motion-rolling') !== null && bodyEl.style.overflow === 'hidden', JSON.stringify({ anims: anims.length, overflow: bodyEl.style.overflow }))
  const capturedFinish = anims[0].onfinish
  const clicksBeforeStop = hostClicks
  stopFoldT()
  check('teardown mid-roll cancels the fill-forwards closing animation', anims[0].playState === 'cancelled', anims[0].playState)
  check('teardown restores inline overflow/boxSizing and rolling attribute', bodyEl.style.overflow === 'auto' && bodyEl.style.boxSizing === 'content-box' && !bodyEl.hasAttribute('data-dsh-motion-rolling'), bodyEl.style.overflow + '/' + bodyEl.style.boxSizing)
  check('teardown removes ui.chatFold handle and onfinish callbacks', tUi.chatFold === undefined && anims[0].onfinish === null)
  if (capturedFinish) capturedFinish()
  await sleep(450) // past the old 200+200ms backstop release timer
  check('late callbacks and backstop timers after teardown never replay clicks', hostClicks === clicksBeforeStop, 'clicks=' + hostClicks)
  ev.defaultPrevented = false
  for (const listener of Array.from(documentListeners.get('click') ?? [])) listener(ev)
  check('teardown removed the capture click listener (no new glide after stop)', anims.length === 1, 'anims=' + anims.length)
}

console.log(failures === 0 ? 'performance helper checks passed' : failures + ' check(s) failed')
process.exit(failures === 0 ? 0 : 1)
