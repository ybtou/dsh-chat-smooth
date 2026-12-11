/**
 * The host contract: every selector this bundle reads, and the page-zoom space
 * its boxes are written in.
 *
 * Each entry below was checked against the running DSH 0.2.3-alpha.4 sources
 * inside its app.asar; a selector this bundle adds must be checked the same way
 * before it is trusted.
 */
const DOM = {
  /** The chat column carrying both flow kinds. */
  CHAT_FLOW: '[data-chat-flow]',
  /** The conversation's scroller; its scrollTop is the position under the tail. */
  CONVERSATION_SCROLL: '[data-conversation-scroll]',
  /** The host's own mark that it is following the tail. */
  FOLLOWING_TAIL: '[data-chat-following-tail]',
  /** The composer seat, the card, its scroll box, and the editable input. */
  COMPOSER_SEAT: '[data-composer-seat]',
  COMPOSER_CARD: '[data-composer-card]',
  COMPOSER_INPUT: '[data-composer-input]',
  COMPOSER_SCROLL: '[data-input-scroll]',
  COMPOSER_TEXTAREA: '[data-composer-seat] textarea',
  /** The reader's own message: an optimistic echo, then the settled row. */
  SUBMISSION_ECHO: '[data-submission-echo]',
  USER_ROW: '[data-chat-flow-kind="user"]',
  MESSAGE_BUBBLE: '[data-message-bubble]',
  /** A streaming answer, and the swept element inside a running row. */
  STREAMING: '[data-streaming]',
  SHIMMER: '[data-shimmer], [data-shimmer-decoration]',
  /** The live turn's row, pinned to the scroller's bottom. */
  CHAT_RUNNING: '[data-chat-running]',
  /** A wrapped process group and its body; the body caps and scrolls on its own. */
  PROCESS_BODY: '[data-step-process-body]',
  PROCESS_CONTENT: '[data-step-process-content]',
  PROCESS_EXPANDED_MODE: 'data-group-expanded-mode',
  /** A thinking row, its phase, and whether the reader opened it. */
  THINK_ROW: '[data-variant="think"]',
  ROW_PHASE: 'data-state',
  RUNNING_STATE: 'running',
  EXPANDED: 'data-expanded',
  DISCLOSURE_HEADER: '[data-disclosure-header]',
  DISCLOSURE_ROW: '[data-disclosure-row]',
  DARK: 'data-ds-dark-theme',
}

/**
 * The page's own pixel space; every box this bundle writes is in it.
 *
 * DeepSeekRuntime applies no page zoom: there is no page-zoom attribute or
 * custom property in the running client, and `getBoundingClientRect` already
 * reports page pixels. The factor is therefore 1, and the conversion functions
 * are kept so every call site reads the same question — and so that a future
 * host-side zoom has one place to change. A root-font heuristic is deliberately
 * absent: the interface font size is a typography setting, and dividing measured
 * geometry by it would move every stand-in and caret the reader sized on purpose.
 */
function pageZoomFactor() {
  return 1
}

function inPagePixels(viewportPixels) {
  return viewportPixels / pageZoomFactor()
}

/** A viewport rect written in the page's own pixels, which is where styles are read. */
function inPageBox(rect) {
  const factor = pageZoomFactor()
  if (factor === 1) {
    return { left: rect.left, top: rect.top, width: rect.width, height: rect.height }
  }
  return {
    left: rect.left / factor,
    top: rect.top / factor,
    width: rect.width / factor,
    height: rect.height / factor,
  }
}

function pageViewport() {
  return {
    width: inPagePixels(document.documentElement.clientWidth),
    height: inPagePixels(document.documentElement.clientHeight),
  }
}

/** The chat column, cached while it stays connected; a session switch replaces it. */
let cachedColumn = null

function conversationColumn() {
  if (cachedColumn === null || !cachedColumn.isConnected) {
    cachedColumn = document.querySelector(DOM.CHAT_FLOW)
  }
  return cachedColumn
}

/** The session id on one element, or null when it carries none. */
function sessionIdOf(node) {
  const value = node.getAttribute('data-conversation-session')
  return value === null || value === '' ? null : value
}

/**
 * The session the conversation column belongs to, read off the page.
 *
 * The host publishes the conversation's session id on its own root. That is the
 * only value here that is guaranteed to differ between two sessions: a value
 * derived from turn numbers or from region names repeats, and a repeat means the
 * previous session's state is never released.
 */
function conversationSessionId() {
  const column = conversationColumn()
  if (column === null) return sessionIdOf(document.body)
  let node = column
  while (node !== null) {
    const id = sessionIdOf(node)
    if (id !== null) return id
    node = node.parentElement
  }
  return null
}

/** Whether a computed colour is painted at all. */
function colorAlpha(color) {
  const match = /^rgba?\(([^)]+)\)$/.exec(color.trim())
  if (match !== null) {
    const parts = match[1].split(',').map((part) => Number.parseFloat(part))
    return Number.isFinite(parts[3] ?? 1) ? parts[3] ?? 1 : 1
  }
  if (color === 'transparent') return 0
  // A form this does not parse is taken as painted: an unknown colour is never
  // read as a hole in the card.
  return 1
}

function colorParts(color) {
  const match = /^rgba?\(([^)]+)\)$/.exec(color.trim())
  if (match === null) return null
  const parts = match[1].split(',').map((part) => Number.parseFloat(part))
  if (parts.length < 3 || parts.some((part) => !Number.isFinite(part))) return null
  return parts
}

/**
 * The bubble a row stands as.
 *
 * The host's own mark answers it; without the mark, breadth-first descent finds
 * the first painted element, because an echo row and a settled row differ by a
 * wrapper.
 */
function userBubble(row) {
  const marked = row.querySelector(DOM.MESSAGE_BUBBLE)
  if (marked !== null) return marked
  const queue = Array.from(row.children)
  while (queue.length > 0) {
    const node = queue.shift()
    if (node === undefined) break
    if (node instanceof HTMLElement && colorAlpha(getComputedStyle(node).backgroundColor) > 0) return node
    for (const child of node.children) queue.push(child)
  }
  return null
}

/** The last settled row of the reader's own, which the echo replaces. */
function lastUserRow() {
  const column = conversationColumn()
  if (column === null) return null
  const rows = column.querySelectorAll(DOM.USER_ROW)
  const last = rows.item(rows.length - 1)
  return last instanceof HTMLElement ? last : null
}

/** Every fresh echo, each handed out once, so a later frame cannot replay an older one. */
function takeFreshEcho(handled) {
  const column = conversationColumn()
  if (column === null) return null
  const fresh = []
  for (const echo of column.querySelectorAll(DOM.SUBMISSION_ECHO)) {
    if (!handled.has(echo)) fresh.push(echo)
  }
  if (fresh.length === 0) return null
  for (const echo of fresh) handled.add(echo)
  const latest = fresh[fresh.length - 1]
  return latest instanceof HTMLElement ? latest : null
}

/** The row standing right now: the echo while it is there, the real row once swapped in. */
function currentRow(previous) {
  const column = conversationColumn()
  if (column === null) return null
  const echo = column.querySelector(DOM.SUBMISSION_ECHO)
  if (echo instanceof HTMLElement && echo !== previous) return echo
  const row = lastUserRow()
  return row === previous ? null : row
}

/** Whether a batch touched a row at all; an unchanged subtree is never walked. */
function touchesUserRow(records) {
  for (const record of records) {
    for (const node of record.addedNodes) if (isRowNode(node)) return true
    for (const node of record.removedNodes) if (isRowNode(node)) return true
  }
  return false
}

function isRowNode(node) {
  return node instanceof HTMLElement && (node.matches(DOM.USER_ROW) || node.querySelector(DOM.USER_ROW) !== null)
}

/** The editable input holding the draft. */
function findComposerInput() {
  return document.querySelector(DOM.COMPOSER_INPUT)
}
