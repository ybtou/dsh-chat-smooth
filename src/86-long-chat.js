/**
 * Long-conversation render saving, adapted from dsh-scroll-boost 0.8.8 for
 * DSH 0.3.0-rc.3 / rc.4 (rc.2 shape unchanged).
 *
 * The host keeps every transcript row in the DOM. Off-screen rows therefore
 * still take part in style, layout and paint even though nobody can see them.
 * This module gives each settled row its own measured content-box height and
 * lets the browser skip the row with content-visibility: auto. The height is a
 * literal written straight onto the row (a var() would be re-resolved for
 * every skipped box on every style pass); a ResizeObserver corrects it while
 * the row is rendered.
 *
 * Two finer-grained skips live beside the rows:
 *   - an expanded compact reasoning body is one tall Markdown subtree inside
 *     one row, so the row is always relevant to the viewport. Its direct
 *     blocks are pinned and skipped one by one once the turn settles;
 *   - the pre inside a code block is pinned the same way, so a long answer
 *     with many fences does not lay out all of them while one is being read.
 *
 * While a reasoning body is still streaming it is never pinned: every token
 * would invalidate every placeholder. It gets contain: layout from the
 * stylesheet instead, and the first scan after data-state turns ok pins it.
 *
 * Unlike dsh-scroll-boost this port only owns the DSH chat transcript. It does
 * not guess third-party containers, does not apply will-change (which changes
 * text antialiasing), and does not include the settings panel. The local
 * preference longChatRender switches it as a whole.
 */

/** One pinned transcript row. */
const LONG_CHAT_ROW_ATTR = 'data-dsh-motion-row'
/** One pinned reasoning block or code-block pre. */
const LONG_CHAT_CHUNK_ATTR = 'data-dsh-motion-chunk'
/** Set on body while a non-virtualized trajectory table may use the static rule. */
const LONG_CHAT_TRAJ_ATTR = 'data-dsh-motion-traj-static'

const LONG_CHAT_ROW_VAR = '--dsh-motion-row-h'
const LONG_CHAT_PIN = 'contain-intrinsic-block-size'
const LONG_CHAT_LEGACY_PIN = 'contain-intrinsic-size'
const LONG_CHAT_CACHE_KEY = 'dsh-chat-smooth:render-cache.v1'

const LONG_CHAT_MIN_ITEMS = 1
const LONG_CHAT_SCAN_DEBOUNCE_MS = 50
const LONG_CHAT_WIDTH_RESET_MS = 180
const LONG_CHAT_SCROLL_IDLE_MS = 120
const LONG_CHAT_SLICE_MS = 8
const LONG_CHAT_MAX_ROWS_PER_SLICE = 60
const LONG_CHAT_MAX_CHUNKS_PER_SLICE = 60
const LONG_CHAT_MAX_CHUNK_BATCH = 24
const LONG_CHAT_MAX_OBSERVED = 200
const LONG_CHAT_MAX_CHUNK_ROOTS = 24
const LONG_CHAT_FAST_ROWS = 120
const LONG_CHAT_FAST_READS = 300
const LONG_CHAT_FAST_BAND = 1.5
const LONG_CHAT_CHUNK_HEIGHT_RATIO = 1.5
const LONG_CHAT_CHUNK_MIN_UNITS = 2
const LONG_CHAT_CODE_MIN_HEIGHT = 120
const LONG_CHAT_CACHE_ROWS = 4000
const LONG_CHAT_CACHE_CHUNKS = 2000
const LONG_CHAT_PERSIST_MS = 2000

/** Stable row identity attributes, in the order the host publishes them. */
const LONG_CHAT_KEY_ATTRS = [
  'data-chat-flow-key',
  'data-chat-anchor-key',
  'data-chat-node-key',
  'data-chat-group-key',
]

/** Elements whose own layout cannot be replaced by an intrinsic placeholder. */
const LONG_CHAT_SKIP_TAGS = new Set([
  'SCRIPT', 'STYLE', 'LINK', 'META', 'BR', 'HR',
  'TEXTAREA', 'INPUT', 'SELECT', 'OPTION',
  'SVG', 'CANVAS', 'VIDEO', 'AUDIO', 'IFRAME',
  'TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'TD', 'TH', 'CODE',
])

/** Interactive widgets that must never sit inside a skipped box. */
const LONG_CHAT_PROTECTED = [
  'canvas', 'iframe', 'video', 'audio',
  '.cm-editor', '.cm-scroller', '.xterm',
  '[data-genui-chart]', '[data-genui-line]', '[data-genui-donut]',
  '[data-genui-svg]', '[data-genui-map]', '[data-genui-3d]',
  '[data-genui-canvas]', '[data-genui-skeleton]', '[data-genui-error]',
  '[contenteditable="true"]', '[aria-live]',
].join(',')

/** The compact Markdown body of an expanded reasoning row. */
const LONG_CHAT_REASONING_SELECTOR = '[data-variant="think"] [data-markdown-variant="compact"], [data-chat-flow] [data-markdown-variant="compact"]'
/** A PTC process group: its direct children are the step boxes worth skipping. */
const LONG_CHAT_STEP_SELECTOR = '[data-step-process-content][data-chat-flow]'
/** A settled code block's scrolling body; the sticky banner stays outside. */
const LONG_CHAT_CODE_SELECTOR = '[data-code-block-content] > pre'

function longChatNow() {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now()
}

function longChatViewportHeight() {
  return window.innerHeight || document.documentElement.clientHeight || 800
}

function longChatElement(node) {
  return !!node && node.nodeType === 1
}

function longChatConnected(node) {
  if (!longChatElement(node)) return false
  if (node.isConnected === false) return false
  if (node.isConnected === true) return true
  return document.documentElement.contains(node)
}

function longChatRect(el) {
  try {
    return el.getBoundingClientRect()
  } catch {
    return null
  }
}

/**
 * The top-level flow rows of the 0.3.0-rc.3 / rc.4 chat column: direct children with a
 * flow key, or rows inside the display:contents conversation.chat.flow anchor.
 */
function longChatFlowItems(column) {
  const items = []
  if (!longChatElement(column)) return items
  const children = column.children || []
  for (let i = 0; i < children.length; i += 1) {
    const child = children[i]
    if (!longChatElement(child)) continue
    if (child.hasAttribute('data-chat-flow-key')) {
      items.push(child)
      continue
    }
    if (child.getAttribute('data-slot') !== 'conversation.chat.flow') continue
    const inner = child.children || []
    for (let j = 0; j < inner.length; j += 1) {
      if (longChatElement(inner[j]) && inner[j].hasAttribute('data-chat-flow-key')) items.push(inner[j])
    }
  }
  return items
}

/** contain-intrinsic-block-size describes the content box, not the border box. */
function longChatContentBoxHeight(height, cs) {
  if (!cs) return height
  const px = (value) => {
    const n = parseFloat(value)
    return Number.isFinite(n) ? n : 0
  }
  const inner = height
    - px(cs.paddingTop) - px(cs.paddingBottom)
    - px(cs.borderTopWidth) - px(cs.borderBottomWidth)
  return inner > 0 ? inner : height
}

function longChatStyle(el) {
  if (typeof getComputedStyle !== 'function') return null
  try {
    return getComputedStyle(el)
  } catch {
    return null
  }
}

function longChatIsHidden(el) {
  if (!longChatElement(el)) return true
  if (el.hasAttribute('hidden')) return true
  try {
    return el.closest('[hidden]') !== null
  } catch {
    return false
  }
}

function longChatIsStreamingRoot(el) {
  try {
    return el.closest('[data-streaming],[data-state="running"]') !== null
  } catch {
    return false
  }
}

function longChatIsGrowingBox(el) {
  if (!longChatElement(el)) return true
  if (el.hasAttribute('data-streaming')) return true
  return el.getAttribute('data-state') === 'running'
}

function longChatIsGrowingSubtree(el) {
  try {
    if (el.matches('[data-streaming],[data-state="running"]')) return true
    return el.querySelector('[data-streaming],[data-state="running"]') !== null
  } catch {
    return true
  }
}

function longChatHasProtectedWidget(el) {
  try {
    if (el.matches(LONG_CHAT_PROTECTED)) return true
    return el.querySelector(LONG_CHAT_PROTECTED) !== null
  } catch {
    return true
  }
}

/**
 * rc.3 gives the host its own fold-motion while deferred collapsing runs: the
 * column carries an empty `data-chat-motion` for the whole running turn as a
 * scope for its margin transitions, and only a row the host is actually
 * collapsing or revealing carries a non-empty value. The scope alone must not
 * switch the long-chat helper off for a whole turn — only a row (or a box
 * inside one) that is the host's own animation subject stands down.
 */
function longChatInHostMotion(el) {
  if (!longChatElement(el)) return false
  if (el.hasAttribute('data-chat-motion')) return true
  try {
    if (el.closest('[data-chat-motion="collapse"], [data-chat-motion="reveal"]') !== null) return true
    return el.querySelector('[data-chat-motion]') !== null
  } catch {
    return false
  }
}

/** Why a row must stay fully rendered, or null when it may be skipped. */
function longChatGuard(row) {
  if (!longChatElement(row)) return 'invalid'
  if (longChatIsHidden(row)) return 'hidden'
  // rc.3 puts data-chat-motion on the column while the host animates its own
  // folds, and on each row it is collapsing or revealing. A pinned row there
  // would compete with the host's inline height/opacity transition.
  if (longChatInHostMotion(row)) return 'motion'
  try {
    if (row.querySelector('[data-chat-motion]') !== null) return 'motion'
  } catch { /* ignore */ }
  if (row.isContentEditable === true) return 'editable'
  if (row.hasAttribute('aria-live')) return 'live'
  if (longChatHasProtectedWidget(row)) return 'embedded-widget'
  try {
    if (row.closest('[aria-live]') !== null) return 'live'
  } catch { /* ignore */ }
  return null
}

function longChatRowStyle(row) {
  if (!longChatElement(row)) return null
  if (LONG_CHAT_SKIP_TAGS.has(row.tagName)) return null
  if (row.isContentEditable === true) return null
  if (row.hasAttribute('aria-live')) return null
  const cs = longChatStyle(row)
  if (cs === null) return null
  if (cs.display === 'none' || cs.visibility === 'hidden') return null
  if (cs.position === 'sticky' || cs.position === 'fixed') return null
  if (cs.display === 'contents' || cs.display.indexOf('table') === 0) return null
  try {
    if (row.querySelector('[aria-live]') !== null) return null
  } catch { /* ignore */ }
  return cs
}

function longChatChildIndex(parent, node) {
  if (!parent || !parent.children) return -1
  for (let i = 0; i < parent.children.length; i += 1) {
    if (parent.children[i] === node) return i
  }
  return -1
}

/** Whether a block child may be pinned and skipped. PRE is allowed only for the code path. */
function longChatChunkable(el, allowPre) {
  if (!longChatElement(el) || !longChatConnected(el)) return null
  if (longChatIsHidden(el)) return null
  if (LONG_CHAT_SKIP_TAGS.has(el.tagName)) return null
  if (el.tagName === 'PRE' && allowPre !== true) return null
  if (el.isContentEditable === true) return null
  if (el.hasAttribute('aria-live')) return null
  if (el.hasAttribute(LONG_CHAT_CHUNK_ATTR)) return null
  if (longChatHasProtectedWidget(el)) return null
  const cs = longChatStyle(el)
  if (cs === null) return null
  if (cs.display === 'none' || cs.display === 'contents') return null
  if (cs.display.indexOf('inline') === 0) return null
  if (cs.display.indexOf('table') === 0) return null
  if (cs.position === 'sticky' || cs.position === 'fixed') return null
  try {
    if (el.querySelector('[aria-live]') !== null) return null
  } catch { /* ignore */ }
  return cs
}

/** Direct chunkable children of a reasoning root or a PTC process group. */
function longChatChunkUnits(root, skipGrowingSubtrees) {
  const units = []
  if (!root || !root.children) return units
  for (let i = 0; i < root.children.length; i += 1) {
    const child = root.children[i]
    if (!longChatElement(child)) continue
    if (longChatChunkable(child, false) === null) continue
    if (longChatIsGrowingBox(child)) continue
    if (skipGrowingSubtrees === true && longChatIsGrowingSubtree(child)) continue
    units.push(child)
  }
  return units
}

function longChatWorthChunking(el) {
  const rect = longChatRect(el)
  if (!rect) return false
  return rect.height > longChatViewportHeight() * LONG_CHAT_CHUNK_HEIGHT_RATIO
}

function longChatViewportDistance(el) {
  const rect = longChatRect(el)
  if (!rect) return Number.MAX_SAFE_INTEGER
  const vh = longChatViewportHeight()
  if (rect.bottom < 0) return -rect.bottom
  if (rect.top > vh) return rect.top - vh
  return 0
}

/** Read the persisted heights, ignoring any shape an older build wrote. */
function longChatReadCache() {
  const rows = new Map()
  const chunks = new Map()
  try {
    const raw = window.localStorage.getItem(LONG_CHAT_CACHE_KEY)
    if (raw === null) return { rows, chunks }
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed === 'object') {
      if (parsed.rows && typeof parsed.rows === 'object') {
        for (const key of Object.keys(parsed.rows)) {
          const value = parsed.rows[key]
          if (typeof value === 'number' && value > 0) rows.set(key, value)
        }
      }
      if (parsed.chunks && typeof parsed.chunks === 'object') {
        for (const key of Object.keys(parsed.chunks)) {
          const value = parsed.chunks[key]
          if (typeof value === 'number' && value > 0) chunks.set(key, value)
        }
      }
    }
  } catch { /* storage unavailable or malformed */ }
  return { rows, chunks }
}

function longChatTrimCache(map, limit) {
  if (map.size <= limit) return
  const stale = Array.from(map.keys()).slice(0, map.size - limit)
  for (const key of stale) map.delete(key)
}

function longChatWriteCache(cache) {
  try {
    longChatTrimCache(cache.rows, LONG_CHAT_CACHE_ROWS)
    longChatTrimCache(cache.chunks, LONG_CHAT_CACHE_CHUNKS)
    window.localStorage.setItem(LONG_CHAT_CACHE_KEY, JSON.stringify({
      rows: Object.fromEntries(cache.rows),
      chunks: Object.fromEntries(cache.chunks),
    }))
  } catch { /* storage full or denied */ }
}

/**
 * Install the long-conversation renderer. Returns the teardown that clears
 * every mark, style pin and observer it installed.
 */
function createLongChatRender() {
  let disposed = false
  let state = null
  let fastHandle = 0
  let fastKind = ''
  let scrollStopTimer = 0
  let lastScrollAt = -1000000
  let mutationTimer = 0
  let persistTimer = 0
  let widthTimer = 0
  let scanEpoch = 0
  let stopMutations = null
  let resizeObserver = null
  let resizeFrame = 0
  let resizeKind = ''
  const pendingResizes = new Map()

  const scheduler = createIdleScheduler({ waitForStreaming: false })

  const schedulePersist = () => {
    if (disposed || state === null || persistTimer !== 0) return
    persistTimer = window.setTimeout(() => {
      persistTimer = 0
      if (!disposed && state !== null && state.cacheDirty) {
        state.cacheDirty = false
        longChatWriteCache(state.cache)
      }
    }, LONG_CHAT_PERSIST_MS)
  }

  const flushCache = () => {
    if (persistTimer !== 0) {
      window.clearTimeout(persistTimer)
      persistTimer = 0
    }
    if (state !== null && state.cacheDirty) {
      state.cacheDirty = false
      longChatWriteCache(state.cache)
    }
  }

  const widthBucket = (el) => {
    if (state === null) return ''
    let width = state.width
    if (!(width > 0)) {
      try {
        const host = el.closest('[data-chat-flow], [data-conversation-scroll]')
        if (host && host.clientWidth > 0) width = host.clientWidth
      } catch { /* ignore */ }
    }
    if (!(width > 0)) return ''
    return '@w' + (Math.round(width / 16) * 16)
  }

  const ownKeyOf = (el) => {
    for (const attr of LONG_CHAT_KEY_ATTRS) {
      const value = el.getAttribute(attr)
      if (value) return attr + ':' + value
    }
    return null
  }

  const rowHeightKey = (row) => {
    const own = ownKeyOf(row)
    return own === null ? null : own + widthBucket(row)
  }

  const chunkHeightKey = (chunk) => {
    const own = ownKeyOf(chunk)
    if (own !== null) return 'c:' + own + widthBucket(chunk)
    let anchor = chunk.parentElement
    let guard = 0
    while (anchor && guard < 8) {
      guard += 1
      const anchorKey = ownKeyOf(anchor)
      if (anchorKey !== null) {
        const path = []
        let node = chunk
        while (node && node !== anchor && path.length < 12) {
          const index = longChatChildIndex(node.parentElement, node)
          if (index < 0) return null
          path.unshift(String(index))
          node = node.parentElement
        }
        if (node === anchor) return 'c:' + anchorKey + '/' + path.join('.') + widthBucket(chunk)
      }
      anchor = anchor.parentElement
    }
    return null
  }

  const rememberRowHeight = (row, height) => {
    if (!(height > 0) || state === null) return
    const key = rowHeightKey(row)
    if (key === null) return
    if (Math.abs((state.cache.rows.get(key) || 0) - height) < 0.5) return
    state.cache.rows.set(key, height)
    state.cacheDirty = true
    schedulePersist()
  }

  const rememberChunkHeight = (chunk, height) => {
    if (!(height > 0) || state === null) return
    const key = chunkHeightKey(chunk)
    if (key === null) return
    if (Math.abs((state.cache.chunks.get(key) || 0) - height) < 0.5) return
    state.cache.chunks.set(key, height)
    state.cacheDirty = true
    schedulePersist()
  }

  const applyRowHeight = (row, height) => {
    const rounded = Math.round(height * 100) / 100
    const value = 'auto ' + rounded + 'px'
    try {
      row.style.setProperty(LONG_CHAT_ROW_VAR, rounded + 'px')
      if (row.style.getPropertyValue(LONG_CHAT_PIN) !== value) row.style.setProperty(LONG_CHAT_PIN, value)
    } catch { /* style unavailable */ }
  }

  const applyChunkHeight = (chunk, height) => {
    const rounded = Math.round(height * 100) / 100
    const value = 'auto ' + rounded + 'px'
    try {
      if (chunk.style.getPropertyValue(LONG_CHAT_PIN) !== value) chunk.style.setProperty(LONG_CHAT_PIN, value)
    } catch { /* style unavailable */ }
  }

  const unobserveNode = (node) => {
    if (state === null || !state.observed.has(node)) return
    state.observed.delete(node)
    if (resizeObserver !== null) {
      try { resizeObserver.unobserve(node) } catch { /* ignore */ }
    }
  }

  const observeNode = (node) => {
    if (state === null || resizeObserver === null) return
    if (state.observed.has(node)) return
    if (state.observed.size >= LONG_CHAT_MAX_OBSERVED) {
      for (const old of Array.from(state.observed)) {
        if (!longChatConnected(old) || (!old.hasAttribute(LONG_CHAT_ROW_ATTR) && !old.hasAttribute(LONG_CHAT_CHUNK_ATTR))) unobserveNode(old)
      }
      if (state.observed.size >= LONG_CHAT_MAX_OBSERVED) return
    }
    try {
      resizeObserver.observe(node)
      state.observed.add(node)
    } catch { /* ignore */ }
  }

  const unmarkRow = (row) => {
    if (!longChatElement(row)) return
    row.removeAttribute(LONG_CHAT_ROW_ATTR)
    try {
      row.style.removeProperty(LONG_CHAT_ROW_VAR)
      row.style.removeProperty(LONG_CHAT_PIN)
      row.style.removeProperty(LONG_CHAT_LEGACY_PIN)
    } catch { /* ignore */ }
    if (state !== null) state.rows.delete(row)
    unobserveNode(row)
  }

  const unmarkChunk = (chunk) => {
    if (!longChatElement(chunk)) return
    chunk.removeAttribute(LONG_CHAT_CHUNK_ATTR)
    try {
      chunk.style.removeProperty(LONG_CHAT_PIN)
      chunk.style.removeProperty(LONG_CHAT_LEGACY_PIN)
    } catch { /* ignore */ }
    if (state !== null) state.chunks.delete(chunk)
    unobserveNode(chunk)
  }

  const releaseChunkRoot = (root) => {
    if (state === null) return
    const entry = state.chunkRoots.get(root)
    if (entry === undefined) return
    for (const chunk of Array.from(entry.chunks)) unmarkChunk(chunk)
    state.chunkRoots.delete(root)
  }

  const clearAllMarks = () => {
    if (state === null) return
    for (const row of Array.from(state.rows)) unmarkRow(row)
    for (const chunk of Array.from(state.chunks)) unmarkChunk(chunk)
    state.rows.clear()
    state.chunks.clear()
    state.chunkRoots.clear()
    state.dirtyRows.clear()
  }

  const measureRow = (row, cs) => {
    let height = 0
    const rect = longChatRect(row)
    if (rect) height = rect.height
    if (!(height > 0)) height = row.offsetHeight || 0
    if (!(height > 0)) return 0
    return longChatContentBoxHeight(height, cs || longChatStyle(row))
  }

  const measureChunk = (chunk, cs) => {
    let height = 0
    const rect = longChatRect(chunk)
    if (rect) height = rect.height
    if (!(height > 0)) height = chunk.offsetHeight || 0
    if (!(height > 0)) return 0
    return longChatContentBoxHeight(height, cs || longChatStyle(chunk))
  }

  const applyRowBatch = (items) => {
    if (state === null || items.length === 0) return 0
    const prepared = []
    for (const item of items) {
      const row = item.row
      if (!longChatConnected(row) || row.hasAttribute(LONG_CHAT_ROW_ATTR)) continue
      if (longChatGuard(row) !== null) continue
      const cs = longChatRowStyle(row)
      if (cs === null) continue
      let height = 0
      let fromCache = false
      if (item.height > 0) {
        height = item.height
      } else {
        const key = rowHeightKey(row)
        const hit = key === null ? 0 : (state.cache.rows.get(key) || 0)
        if (hit > 0) {
          height = hit
          fromCache = true
        } else {
          height = measureRow(row, cs)
        }
      }
      if (!(height > 0)) continue
      prepared.push({ row, height, fromCache })
    }
    for (const item of prepared) {
      applyRowHeight(item.row, item.height)
      item.row.setAttribute(LONG_CHAT_ROW_ATTR, '')
      state.rows.add(item.row)
      observeNode(item.row)
      if (!item.fromCache) rememberRowHeight(item.row, item.height)
    }
    return prepared.length
  }

  const pruneRows = (rows) => {
    if (state === null) return
    const live = new Set(rows)
    for (const row of Array.from(state.rows)) {
      if (!longChatConnected(row) || !live.has(row)) unmarkRow(row)
    }
  }

  const pruneChunkRoots = () => {
    if (state === null) return
    for (const [root, entry] of Array.from(state.chunkRoots)) {
      if (!longChatConnected(root) || longChatIsHidden(root) || longChatIsStreamingRoot(root) || longChatInHostMotion(root)) {
        releaseChunkRoot(root)
        continue
      }
      if (entry.children > root.children.length) {
        releaseChunkRoot(root)
        continue
      }
      let lost = false
      for (const chunk of entry.chunks) {
        if (!longChatConnected(chunk) || !chunk.hasAttribute(LONG_CHAT_CHUNK_ATTR)) {
          lost = true
          break
        }
      }
      if (lost) releaseChunkRoot(root)
    }
  }

  const collectChunkTargets = () => {
    const targets = []
    const seen = new Set()

    const pushRoot = (root, skipGrowingSubtrees, code) => {
      if (state === null || seen.has(root)) return
      seen.add(root)
      if (!longChatConnected(root) || longChatIsHidden(root)) return
      if (longChatIsStreamingRoot(root)) return
      if (longChatInHostMotion(root)) return
      const tracked = state.chunkRoots.get(root)
      let units
      if (code === true) {
        if (longChatChunkable(root, true) === null) return
        const rect = longChatRect(root)
        if (!rect || rect.height < LONG_CHAT_CODE_MIN_HEIGHT) return
        units = [root]
      } else {
        if (!longChatWorthChunking(root)) return
        units = longChatChunkUnits(root, skipGrowingSubtrees)
        if (units.length < LONG_CHAT_CHUNK_MIN_UNITS && tracked === undefined) return
      }
      const missing = tracked === undefined ? units : units.filter((unit) => !tracked.chunks.has(unit))
      if (missing.length === 0) return
      targets.push({
        root,
        units: missing,
        existing: tracked === undefined ? null : tracked,
        code: code === true,
        distance: longChatViewportDistance(root),
      })
    }

    let groups = []
    try { groups = Array.from(document.querySelectorAll(LONG_CHAT_STEP_SELECTOR)) } catch { groups = [] }
    for (const group of groups) pushRoot(group, true, false)

    let bodies = []
    try { bodies = Array.from(document.querySelectorAll(LONG_CHAT_REASONING_SELECTOR)) } catch { bodies = [] }
    for (const body of bodies) {
      try {
        if (body.closest(LONG_CHAT_STEP_SELECTOR) !== null) continue
        if (body.closest('[' + LONG_CHAT_CHUNK_ATTR + ']') !== null) continue
      } catch { continue }
      pushRoot(body, false, false)
    }

    let pres = []
    try { pres = Array.from(document.querySelectorAll(LONG_CHAT_CODE_SELECTOR)) } catch { pres = [] }
    for (const pre of pres) {
      try {
        if (pre.closest(LONG_CHAT_STEP_SELECTOR) !== null) continue
        if (pre.closest(LONG_CHAT_REASONING_SELECTOR) !== null) continue
        if (pre.closest('[' + LONG_CHAT_CHUNK_ATTR + ']') !== null) continue
      } catch { continue }
      pushRoot(pre, false, true)
    }

    targets.sort((a, b) => a.distance - b.distance)
    return targets.slice(0, LONG_CHAT_MAX_CHUNK_ROOTS)
  }

  const syncTrajectoryRule = () => {
    let ports = []
    try { ports = Array.from(document.querySelectorAll('[data-trajectory-scroll]')) } catch { ports = [] }
    let staticOK = ports.length > 0
    for (const port of ports) {
      try {
        if (port.querySelector('[data-virtual-spacer]') !== null) {
          staticOK = false
          break
        }
      } catch {
        staticOK = false
        break
      }
    }
    if (staticOK) document.body.setAttribute(LONG_CHAT_TRAJ_ATTR, '')
    else document.body.removeAttribute(LONG_CHAT_TRAJ_ATTR)
  }

  const ensureColumn = () => {
    if (state === null) return null
    const column = conversationColumn()
    if (column !== state.column) {
      clearAllMarks()
      if (resizeObserver !== null && state.observedColumn !== null) {
        try { resizeObserver.unobserve(state.observedColumn) } catch { /* ignore */ }
      }
      state.column = column
      state.observedColumn = column
      state.width = column === null ? 0 : column.clientWidth || 0
      if (resizeObserver !== null && column !== null) {
        try { resizeObserver.observe(column) } catch { /* ignore */ }
      }
    }
    return column
  }

  const drainDirtyRows = () => {
    if (state === null || state.dirtyRows.size === 0) return
    for (const row of Array.from(state.dirtyRows)) {
      if (!longChatConnected(row)) continue
      if (!row.hasAttribute(LONG_CHAT_ROW_ATTR)) continue
      const key = rowHeightKey(row)
      if (key !== null) {
        state.cache.rows.delete(key)
        state.cacheDirty = true
      }
      unmarkRow(row)
    }
    state.dirtyRows.clear()
  }

  const createWork = () => {
    if (state === null) return null
    const column = ensureColumn()
    syncTrajectoryRule()
    if (column === null) return null
    drainDirtyRows()
    const rows = longChatFlowItems(column)
    pruneRows(rows)
    pruneChunkRoots()
    const rowQueue = []
    if (rows.length >= LONG_CHAT_MIN_ITEMS) {
      for (const row of rows) {
        if (!row.hasAttribute(LONG_CHAT_ROW_ATTR)) rowQueue.push(row)
      }
    }
    return {
      phase: 'rows',
      rowQueue,
      rowIndex: 0,
      chunkTargets: null,
      chunkTargetIndex: 0,
      chunkUnitIndex: 0,
      startedAt: longChatNow(),
    }
  }

  const processRows = (work, deadline, started) => {
    if (state === null) return
    while (work.rowIndex < work.rowQueue.length) {
      if (longChatNow() - started >= budgetOf(deadline)) return
      const batch = []
      while (work.rowIndex < work.rowQueue.length && batch.length < LONG_CHAT_MAX_ROWS_PER_SLICE) {
        const row = work.rowQueue[work.rowIndex]
        work.rowIndex += 1
        batch.push({ row })
      }
      applyRowBatch(batch)
    }
    work.phase = 'chunks'
  }

  function budgetOf(deadline) {
    let budget = LONG_CHAT_SLICE_MS
    if (deadline && typeof deadline.timeRemaining === 'function') {
      try { budget = Math.min(budget, Math.max(1, deadline.timeRemaining())) } catch { /* ignore */ }
    }
    return budget
  }

  const processChunks = (work, deadline, started) => {
    if (state === null) return false
    while (work.chunkTargetIndex < work.chunkTargets.length) {
      if (longChatNow() - started >= budgetOf(deadline)) return false
      const target = work.chunkTargets[work.chunkTargetIndex]
      const root = target.root
      if (!longChatConnected(root) || longChatIsHidden(root) || longChatIsStreamingRoot(root) || longChatInHostMotion(root)) {
        work.chunkTargetIndex += 1
        work.chunkUnitIndex = 0
        continue
      }
      if (!target.units) target.units = []
      let wrote = 0
      while (work.chunkUnitIndex < target.units.length && wrote < LONG_CHAT_MAX_CHUNK_BATCH) {
        const chunk = target.units[work.chunkUnitIndex]
        work.chunkUnitIndex += 1
        if (!longChatConnected(chunk) || chunk.hasAttribute(LONG_CHAT_CHUNK_ATTR)) continue
        const cs = longChatChunkable(chunk, target.code)
        if (cs === null) continue
        if (target.code !== true && longChatIsGrowingBox(chunk)) continue
        if (target.code === true && longChatIsStreamingRoot(chunk)) continue
        const key = chunkHeightKey(chunk)
        const hit = key === null ? 0 : (state.cache.chunks.get(key) || 0)
        let height = hit
        if (!(height > 0)) {
          height = measureChunk(chunk, cs)
          if (height > 0) rememberChunkHeight(chunk, height)
        }
        if (!(height > 0)) continue
        applyChunkHeight(chunk, height)
        chunk.setAttribute(LONG_CHAT_CHUNK_ATTR, '')
        state.chunks.add(chunk)
        observeNode(chunk)
        wrote += 1
      }
      if (work.chunkUnitIndex < target.units.length) continue
      const entry = target.existing || { children: 0, chunks: new Set() }
      for (const chunk of target.units) {
        if (chunk.hasAttribute(LONG_CHAT_CHUNK_ATTR)) entry.chunks.add(chunk)
      }
      entry.children = root.children.length
      if (entry.chunks.size > 0) state.chunkRoots.set(root, entry)
      work.chunkTargetIndex += 1
      work.chunkUnitIndex = 0
      if (wrote === 0 && work.chunkTargetIndex < work.chunkTargets.length) continue
    }
    return true
  }

  const runSlice = (deadline) => {
    if (disposed || state === null) return
    if (longChatNow() - lastScrollAt < LONG_CHAT_SCROLL_IDLE_MS) {
      requestScan(120)
      return
    }
    if (state.work === null) state.work = createWork()
    if (state.work === null) return
    const work = state.work
    const started = longChatNow()
    if (work.phase === 'rows') {
      processRows(work, deadline, started)
      if (work.phase !== 'chunks') {
        requestScan(0)
        return
      }
      // Chunks are collected after the rows are marked: a root inside an
      // off-screen row is already skipped and must not be measured again.
      work.chunkTargets = collectChunkTargets()
      if (work.chunkTargets.length === 0) {
        state.work = null
        return
      }
    }
    const done = processChunks(work, deadline, started)
    if (done) {
      state.work = null
      return
    }
    requestScan(0)
  }

  const requestScan = (delay) => {
    if (disposed) return
    scanEpoch += 1
    const epoch = scanEpoch
    scheduler.run(() => {
      if (disposed || epoch !== scanEpoch) return
      runSlice()
    }, delay === undefined ? 0 : delay)
  }

  const onMutationRecords = (records) => {
    if (disposed || state === null) return
    let need = false
    for (const record of records) {
      if (record.type === 'attributes') {
        const name = record.attributeName
        if (name === 'data-state' || name === 'data-streaming' || name === 'hidden' ||
            name === 'data-expanded' || name === 'data-open' || name === 'data-chat-motion') {
          need = true
        }
        let host = null
        try { host = record.target.closest('[' + LONG_CHAT_ROW_ATTR + ']') } catch { host = null }
        if (name === 'data-chat-motion' && state.rows.size > 0) {
          // The attribute lands on the column, not inside any pinned row: walk
          // the rows this helper owns so a host motion scope unpins all of them.
          for (const row of state.rows) {
            if (longChatInHostMotion(row)) state.dirtyRows.add(row)
            else {
              try { if (row.querySelector('[data-chat-motion]') !== null) state.dirtyRows.add(row) } catch { /* ignore */ }
            }
          }
        }
        if (host !== null && name !== 'data-streaming' && name !== 'data-state') {
          let streaming = false
          try { streaming = record.target.closest('[data-streaming],[data-state="running"],[data-chat-running]') !== null } catch { /* ignore */ }
          if (!streaming) state.dirtyRows.add(host)
        }
        continue
      }
      let insideStream = false
      try { insideStream = record.target.closest('[data-streaming],[data-state="running"],[data-chat-running]') !== null } catch { /* ignore */ }
      if (!insideStream) {
        for (const node of record.addedNodes) {
          if (longChatElement(node)) {
            need = true
            break
          }
        }
        if (record.removedNodes && record.removedNodes.length > 0) need = true
      }
    }
    if (!need) return
    if (mutationTimer !== 0) window.clearTimeout(mutationTimer)
    mutationTimer = window.setTimeout(() => {
      mutationTimer = 0
      if (disposed || state === null) return
      state.work = null
      scheduleFastPass()
      requestScan(0)
    }, LONG_CHAT_SCAN_DEBOUNCE_MS)
  }

  const scheduleFastPass = () => {
    if (disposed || fastHandle !== 0) return
    const run = () => {
      fastHandle = 0
      fastKind = ''
      runFastPass()
    }
    if (typeof window.requestAnimationFrame === 'function') {
      fastKind = 'raf'
      fastHandle = window.requestAnimationFrame(run)
    } else {
      fastKind = 'timeout'
      fastHandle = window.setTimeout(run, 0)
    }
  }

  const cancelFastPass = () => {
    if (fastHandle === 0) return
    if (fastKind === 'raf' && typeof window.cancelAnimationFrame === 'function') window.cancelAnimationFrame(fastHandle)
    else window.clearTimeout(fastHandle)
    fastHandle = 0
    fastKind = ''
  }

  const runFastPass = () => {
    if (disposed || state === null) return
    if (document.hidden) {
      requestScan(0)
      return
    }
    if (longChatNow() - lastScrollAt < LONG_CHAT_SCROLL_IDLE_MS) {
      requestScan(120)
      return
    }
    const column = ensureColumn()
    if (column === null) return
    const rows = longChatFlowItems(column)
    pruneRows(rows)
    if (rows.length < LONG_CHAT_MIN_ITEMS) {
      requestScan(0)
      return
    }
    const vh = longChatViewportHeight()
    const bandTop = vh * LONG_CHAT_FAST_BAND
    const bandBottom = -vh * 0.5
    const items = []
    let reads = 0
    for (const row of rows) {
      if (items.length >= LONG_CHAT_FAST_ROWS || reads >= LONG_CHAT_FAST_READS) break
      if (row.hasAttribute(LONG_CHAT_ROW_ATTR)) continue
      if (longChatGuard(row) !== null) continue
      const rect = longChatRect(row)
      if (!rect) continue
      reads += 1
      if (rect.bottom < bandBottom || rect.top > bandTop) continue
      const cs = longChatRowStyle(row)
      if (cs === null) continue
      const height = longChatContentBoxHeight(rect.height, cs)
      if (height > 0) items.push({ row, height })
    }
    applyRowBatch(items)
    requestScan(0)
  }

  const handleWidthChange = (width) => {
    if (state === null) return
    if (!(width > 0)) return
    if (!(state.width > 0)) {
      state.width = width
      return
    }
    if (Math.abs(width - state.width) <= 1) return
    state.width = width
    state.work = null
    clearAllMarks()
    if (widthTimer !== 0) window.clearTimeout(widthTimer)
    widthTimer = window.setTimeout(() => {
      widthTimer = 0
      if (disposed) return
      scheduleFastPass()
      requestScan(0)
    }, LONG_CHAT_WIDTH_RESET_MS)
  }

  // ResizeObserver reports are collected here and applied on the next animation
  // frame. Writing an intrinsic size inside the callback changes the very box
  // being observed; Chrome then reports "ResizeObserver loop completed with
  // undelivered notifications". A frame-later write keeps the observer quiet.
  const flushResizes = () => {
    resizeFrame = 0
    resizeKind = ''
    if (disposed || state === null) {
      pendingResizes.clear()
      return
    }
    const entries = Array.from(pendingResizes.values())
    pendingResizes.clear()
    for (const entry of entries) {
      const target = entry.target
      if (!longChatConnected(target)) continue
      if (target === state.column) {
        handleWidthChange(entry.width)
        continue
      }
      const inner = entry.height
      if (!(inner > 0)) continue
      if (target.hasAttribute(LONG_CHAT_CHUNK_ATTR)) {
        let current = 0
        try { current = parseFloat(target.style.getPropertyValue(LONG_CHAT_PIN).replace('auto ', '')) } catch { current = 0 }
        if (Number.isFinite(current) && Math.abs(current - inner) < 0.5) continue
        applyChunkHeight(target, inner)
        rememberChunkHeight(target, inner)
        continue
      }
      if (!target.hasAttribute(LONG_CHAT_ROW_ATTR)) continue
      let current = 0
      try { current = parseFloat(target.style.getPropertyValue(LONG_CHAT_ROW_VAR)) } catch { current = 0 }
      if (Number.isFinite(current) && Math.abs(current - inner) < 0.5) continue
      applyRowHeight(target, inner)
      rememberRowHeight(target, inner)
    }
  }

  const setupResizeObserver = () => {
    if (typeof ResizeObserver !== 'function') return
    resizeObserver = new ResizeObserver((entries) => {
      if (disposed || state === null) return
      for (const entry of entries) {
        const rect = entry.contentRect
        pendingResizes.set(entry.target, {
          target: entry.target,
          width: rect ? rect.width : 0,
          height: rect ? rect.height : 0,
        })
      }
      if (resizeFrame !== 0) return
      if (typeof window.requestAnimationFrame === 'function') {
        resizeKind = 'raf'
        resizeFrame = window.requestAnimationFrame(flushResizes)
      } else {
        resizeKind = 'timeout'
        resizeFrame = window.setTimeout(flushResizes, 0)
      }
    })
  }

  const onVisibility = () => {
    if (disposed || document.hidden) return
    scheduleFastPass()
    requestScan(0)
  }

  const onScroll = () => {
    lastScrollAt = longChatNow()
    if (scrollStopTimer !== 0) window.clearTimeout(scrollStopTimer)
    scrollStopTimer = window.setTimeout(() => {
      scrollStopTimer = 0
      if (disposed) return
      scheduleFastPass()
      requestScan(0)
    }, LONG_CHAT_SCROLL_IDLE_MS + 40)
  }

  const stop = () => {
    if (disposed) return
    disposed = true
    if (mutationTimer !== 0) window.clearTimeout(mutationTimer)
    if (widthTimer !== 0) window.clearTimeout(widthTimer)
    if (scrollStopTimer !== 0) window.clearTimeout(scrollStopTimer)
    cancelFastPass()
    if (resizeFrame !== 0) {
      if (resizeKind === 'raf' && typeof window.cancelAnimationFrame === 'function') window.cancelAnimationFrame(resizeFrame)
      else window.clearTimeout(resizeFrame)
      resizeFrame = 0
      resizeKind = ''
    }
    pendingResizes.clear()
    flushCache()
    scheduler.dispose()
    if (stopMutations !== null) {
      stopMutations()
      stopMutations = null
    }
    if (resizeObserver !== null) {
      try { resizeObserver.disconnect() } catch { /* ignore */ }
      resizeObserver = null
    }
    document.removeEventListener('scroll', onScroll, true)
    document.removeEventListener('visibilitychange', onVisibility)
    clearAllMarks()
    document.body.removeAttribute(LONG_CHAT_TRAJ_ATTR)
    state = null
  }

  state = {
    column: null,
    observedColumn: null,
    width: 0,
    rows: new Set(),
    chunks: new Set(),
    chunkRoots: new Map(),
    observed: new Set(),
    dirtyRows: new Set(),
    cache: longChatReadCache(),
    cacheDirty: false,
    work: null,
  }

  setupResizeObserver()
  if (typeof subscribeMutations === 'function') {
    stopMutations = subscribeMutations(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-state', 'data-streaming', 'hidden', 'data-expanded', 'data-open', 'data-chat-motion'],
    }, onMutationRecords)
  }
  document.addEventListener('scroll', onScroll, true)
  document.addEventListener('visibilitychange', onVisibility)
  scheduleFastPass()
  requestScan(0)

  return stop
}
