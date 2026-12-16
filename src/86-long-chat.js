/**
 * Long-conversation render saving: off-screen flow items skip layout and paint.
 *
 * Adapted from dsh-perf-boost for DSH 0.3.0-rc.2. The host column is
 * [data-chat-flow]; its top-level rows carry [data-chat-flow-key] (or sit
 * inside the conversation.chat.flow slot anchor). One attribute on the column
 * makes CSS apply content-visibility: auto to every row — new rows inherit it
 * without JS touching each item. The last four rows and any aria-busy row stay
 * rendered; large code blocks get their own skip rule with a 300px guess.
 *
 * The scan runs only on idle time (createIdleScheduler), never on a DOM
 * subtree: marking the column once is enough, new rows follow through CSS.
 */
const LONG_CHAT_MIN_ITEMS = 24
const LONG_CHAT_SCAN_MS = 2500
const LONG_CHAT_AVG_SAMPLE = 30
const LONG_CHAT_DEFAULT_HEIGHT_PX = 220
const LONG_CHAT_MIN_HEIGHT_PX = 48
const LONG_CHAT_CV_ATTR = 'data-dsh-motion-cv'
const LONG_CHAT_SIZE_VAR = '--dsh-motion-cv-size'

/** The top-level flow rows of the chat column in 0.3.0-rc.2 (direct or behind the flow slot anchor). */
function longChatFlowItems(column) {
  const items = []
  const children = column.children
  for (let i = 0; i < children.length; i += 1) {
    const child = children[i]
    if (child.hasAttribute('data-chat-flow-key')) {
      items.push(child)
      continue
    }
    if (child.getAttribute('data-slot') !== 'conversation.chat.flow') continue
    const inner = child.children
    for (let j = 0; j < inner.length; j += 1) {
      if (inner[j].hasAttribute('data-chat-flow-key')) items.push(inner[j])
    }
  }
  return items
}

/** Average height of up to 30 rows, the placeholder every skipped row reserves. */
function longChatAverageHeight(items) {
  const count = Math.min(items.length, LONG_CHAT_AVG_SAMPLE)
  let sum = 0
  let measured = 0
  for (let i = 0; i < count; i += 1) {
    let height = 0
    try { height = items[i].getBoundingClientRect().height } catch { height = 0 }
    if (height > 0) {
      sum += height
      measured += 1
    }
  }
  if (measured === 0) return LONG_CHAT_DEFAULT_HEIGHT_PX
  return Math.max(LONG_CHAT_MIN_HEIGHT_PX, Math.round(sum / measured))
}

/**
 * Install the long-conversation render saving. Returns the teardown that clears
 * the column mark, its measured height, the interval and every pending idle task.
 */
function createLongChatRender() {
  let disposed = false
  let marked = null
  const scheduler = createIdleScheduler()

  const clearMark = () => {
    if (marked === null) return
    marked.removeAttribute(LONG_CHAT_CV_ATTR)
    try { marked.style.removeProperty(LONG_CHAT_SIZE_VAR) } catch { /* style unavailable */ }
    marked = null
  }

  const scan = () => {
    if (disposed) return
    const column = conversationColumn()
    if (column === null) {
      clearMark()
      return
    }
    // Once marked, new rows follow through CSS: only a replaced column needs work.
    if (marked === column && column.isConnected) return
    clearMark()
    const items = longChatFlowItems(column)
    if (items.length < LONG_CHAT_MIN_ITEMS) return
    const height = longChatAverageHeight(items)
    column.setAttribute(LONG_CHAT_CV_ATTR, '')
    try { column.style.setProperty(LONG_CHAT_SIZE_VAR, height + 'px') } catch { /* style unavailable */ }
    marked = column
  }

  const requestScan = () => scheduler.run(scan, 400)
  const onVisibility = () => { if (!document.hidden) requestScan() }
  document.addEventListener('visibilitychange', onVisibility)
  const interval = window.setInterval(requestScan, LONG_CHAT_SCAN_MS)
  requestScan()

  return () => {
    if (disposed) return
    disposed = true
    window.clearInterval(interval)
    document.removeEventListener('visibilitychange', onVisibility)
    scheduler.dispose()
    clearMark()
  }
}
