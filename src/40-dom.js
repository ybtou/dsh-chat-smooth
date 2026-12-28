/**
 * The host contract for this plugin's own fragments: the selectors they read, and
 * the page-zoom space their boxes are written in.
 *
 * The vendored half keeps its own table (`vendor/src/contracts/dom.ts`), so a
 * selector appears here only when a fragment under `src/` reads it.
 *
 * Each entry below was re-checked against the running DSH 0.3.0-rc.3 sources
 * inside its app.asar and the npm 0.3.0-rc.4 packages; a selector this bundle
 * adds must be checked the same way before it is trusted. rc.3 adds a second, nested streaming mark on the
 * reasoning summary (ReasoningRow), so code that needs the answer container
 * must resolve the outermost mark rather than take the nearest one.
 */
const DOM = {
  /** The chat column carrying both flow kinds. */
  CHAT_FLOW: '[data-chat-flow]',
  /** The conversation's scroller; its scrollTop is the position under the tail. */
  CONVERSATION_SCROLL: '[data-conversation-scroll]',
  /** The composer card, its scroll box, and the editable input. */
  COMPOSER_CARD: '[data-composer-card]',
  COMPOSER_INPUT: '[data-composer-input]',
  COMPOSER_SCROLL: '[data-input-scroll]',
  /** The reader's own message: an optimistic echo, then the settled row. */
  SUBMISSION_ECHO: '[data-submission-echo]',
  USER_ROW: '[data-chat-flow-kind="user"]',
  MESSAGE_BUBBLE: '[data-message-bubble]',
  /** A streaming answer. */
  STREAMING: '[data-streaming]',
  /** The same mark as an attribute name, for the places that ask a single element. */
  STREAMING_ATTRIBUTE: 'data-streaming',
  /** A wrapped process group's body: a tool call or a service report, not the answer's prose. */
  PROCESS_BODY: '[data-step-process-body]',
  /** A fold: the host's DisclosureRow, and every other control that opens and closes something. */
  DISCLOSURE_ROW: '[data-disclosure-row]',
  /** Optional DisclosureRow wrapper; when present, the body is its sibling rather than the row's. */
  DISCLOSURE_HEADER: '[data-disclosure-header]',
  /** A DisclosureRow that has a body to open; a row without one draws no chevron. */
  DISCLOSURE_EXPANDABLE: '[data-expandable="true"]',
  /** A process group's root; its header's collapse is carried by this element's height. */
  PROCESS_GROUP: '[data-step-process]',
  /** The host's turn-process header button; its collapse is the host's own animation. */
  TURN_PROCESS: '[data-turn-process]',
  /** A member row inside a process group; the host animates these itself. */
  TURN_PROCESS_MEMBER: '[data-turn-process-member]',
  /** On a disclosure row while it is open. An attribute name, not a selector. */
  EXPANDED_ATTRIBUTE: 'data-expanded',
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

/** The answer container a node belongs to, resolving rc.3's nested streaming marks to the outermost. */
function streamingContainerOf(node) {
  if (!(node instanceof Element)) return null
  let container = null
  for (let at = node; at !== null; at = at.parentElement) {
    if (at.hasAttribute(DOM.STREAMING_ATTRIBUTE)) container = at
  }
  return container
}

/** Every outermost streaming container on the page. rc.3 also marks the reasoning summary inside the answer. */
function streamingContainers() {
  const containers = []
  for (const node of document.querySelectorAll(DOM.STREAMING)) {
    if (!(node instanceof Element)) continue
    let nested = false
    for (let at = node.parentElement; at !== null; at = at.parentElement) {
      if (at.hasAttribute(DOM.STREAMING_ATTRIBUTE)) { nested = true; break }
    }
    if (!nested) containers.push(node)
  }
  return containers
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

/**
 * A fresh echo, handed out once, so a later frame cannot replay an older one.
 * When `match` is given, pick the first matching echo and leave non-matching
 * ones unhandled so a later batch (or their own watcher) can still take them.
 */
function takeFreshEcho(handled, match) {
  const column = conversationColumn()
  if (column === null) return null
  const fresh = []
  for (const echo of column.querySelectorAll(DOM.SUBMISSION_ECHO)) {
    if (!handled.has(echo)) fresh.push(echo)
  }
  if (fresh.length === 0) return null
  if (typeof match === 'function') {
    let chosen = null
    for (const echo of fresh) {
      if (echo instanceof HTMLElement && match(echo)) { chosen = echo; break }
    }
    if (chosen === null) return null
    handled.add(chosen)
    return chosen
  }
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

/** The editable input holding the draft, inside `scope` when one composer of several is meant. */
function findComposerInput(scope = document) {
  return scope.querySelector(DOM.COMPOSER_INPUT)
}
