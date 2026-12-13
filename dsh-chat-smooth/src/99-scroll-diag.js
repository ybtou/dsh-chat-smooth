/**
 * Scroll diagnostics: records every write to the conversation's scroll position, with a stack.
 *
 * "After the answer finishes it jumps to where the message was sent" names a symptom but not a
 * writer. This bundle writes the position in only two places, both within a hundred and twenty
 * pixels, and a jump to the sent message is a whole turn — so the write is either the host's or
 * something this bundle does that changes layout and makes the host correct for it. Guessing
 * between those has cost this project badly before; a stack answers it outright.
 *
 * Nothing here changes behaviour: the accessor delegates to the platform setter, and only
 * records writes that move the position by a pixel or more. Read it after reproducing with
 * `__dshScrollLog`.
 */

const SCROLL_LOG_KEY = '__dshScrollLog'
/** A write smaller than this is a spring's own step and says nothing about the jump. */
const SCROLL_LOG_MIN_PX = 1
/** Entries kept; enough for one answer, small enough to paste. */
const SCROLL_LOG_MAX = 120
/** How long the column is sampled after an answer ends. */
const SCROLL_AFTER_MS = 1200

/**
 * The element that actually scrolls the conversation.
 *
 * The first attempt walked up from the flow and demanded a container that already overflowed,
 * which found nothing: the recorder attached to no element at all, and the empty write list it
 * produced was read as "nobody writes the position" when it only meant "nobody was listening".
 * So the search starts at the element the host marks, accepts a container that does not overflow
 * yet — the answer has not arrived when the recorder is installed — and says out loud what it
 * chose.
 */
function findScrollport() {
  const marked = document.querySelector(DOM.CONVERSATION_SCROLL)
  const flow = document.querySelector(DOM.CHAT_FLOW)
  const start = marked ?? flow
  if (start === null) return null
  const scrolls = (value) => value === 'auto' || value === 'scroll' || value === 'hidden' || value === 'clip'
  for (let node = start; node !== null; node = node.parentElement) {
    const style = getComputedStyle(node)
    if (scrolls(style.overflowY) && node.scrollHeight > node.clientHeight + 1) return node
  }
  // Nothing overflows yet: the marked element is still the one the host will pin.
  if (marked !== null && scrolls(getComputedStyle(marked).overflowY)) return marked
  if (flow !== null && scrolls(getComputedStyle(flow.parentElement ?? flow).overflowY)) {
    return flow.parentElement ?? flow
  }
  return document.scrollingElement
}

/** Install the scroll recorder. Returns a teardown that puts the platform accessor back. */
function createScrollDiagnostics() {
  const log = []
  globalThis[SCROLL_LOG_KEY] = log
  const elapsed = () => Math.round(performance.now())

  /** The description a stack frame needs to be useful: function, file, line. */
  const frames = (depth) => {
    const stack = new Error().stack ?? ''
    return stack.split('\n').slice(2, 2 + depth).map((line) => line.trim().replace(/^at\s+/, ''))
  }

  let watched = null
  let restore = null

  const watch = () => {
    const port = findScrollport()
    if (port === null || port === watched) return
    if (restore !== null) restore()
    watched = port
    const descriptor = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop')
    if (descriptor === undefined || descriptor.get === undefined || descriptor.set === undefined) return
    const entry = {
      element: port.tagName.toLowerCase() + '.' + String(port.className ?? '').split(/\s+/).slice(0, 2).join('.'),
      scrollHeight: Math.round(port.scrollHeight),
      clientHeight: Math.round(port.clientHeight),
      firstAt: elapsed(),
    }
    log.push({ kind: 'watch', ...entry })
    Object.defineProperty(port, 'scrollTop', {
      configurable: true,
      get() {
        return descriptor.get.call(this)
      },
      set(value) {
        const from = descriptor.get.call(this)
        if (Math.abs(value - from) >= SCROLL_LOG_MIN_PX) {
          log.push({
            kind: 'write',
            via: 'scrollTop',
            at: elapsed(),
            from: Math.round(from),
            to: Math.round(value),
            delta: Math.round(value - from),
            streaming: document.querySelector(DOM.STREAMING) !== null,
            stack: frames(6),
          })
          if (log.length > SCROLL_LOG_MAX) log.shift()
        }
        descriptor.set.call(this, value)
      },
    })
    // `scrollTo` and `scroll` move the position without assigning the property, so a reset made
    // through either is invisible to the accessor above. The last recording showed two host
    // writes that both started from zero — the first of them had just written two hundred and
    // twenty-five thousand — so something reset the position in between and left no trace. Both
    // methods are wrapped and logged the same way, with the value the call actually left behind.
    const originalMethods = { scrollTo: port.scrollTo, scroll: port.scroll }
    const recordMethod = (name, args) => {
      const before = descriptor.get.call(port)
      originalMethods[name].apply(port, args)
      const after = descriptor.get.call(port)
      if (Math.abs(after - before) < SCROLL_LOG_MIN_PX) return
      log.push({
        kind: 'write',
        via: name,
        at: elapsed(),
        from: Math.round(before),
        to: Math.round(after),
        delta: Math.round(after - before),
        streaming: document.querySelector(DOM.STREAMING) !== null,
        stack: frames(6),
      })
      if (log.length > SCROLL_LOG_MAX) log.shift()
    }
    port.scrollTo = function (...args) { recordMethod('scrollTo', args) }
    port.scroll = function (...args) { recordMethod('scroll', args) }
    restore = () => {
      delete port.scrollTop
      port.scrollTo = originalMethods.scrollTo
      port.scroll = originalMethods.scroll
      restore = null
    }
  }

  // The host may replace the scroller when a conversation is switched, and the conversation is
  // not mounted yet when this is installed — so every arrival retries. `watch` returns at once
  // when the element it holds is still the right one.
  watch()
  const stopArrivals = subscribeMutations(document.body, {
    childList: true,
    subtree: true,
    skipQuiet: true,
  }, () => {
    if (watched === null || !watched.isConnected) watch()
  })

  /**
   * Sample the column for the moment after an answer finishes.
   *
   * A jump up at that instant has two possible shapes, and the scroll log alone cannot tell
   * them apart: someone writes the position, or nobody writes and the column simply gets
   * shorter — the host collapses the process group to its finished one-line form the moment
   * the answer ends, and a column that loses a screenful moves every character on it up by
   * that screenful. Sampling `scrollHeight` beside `scrollTop` shows which: a write moves the
   * first alone, a collapse moves `scrollHeight` with no write at all.
   */
  let sampling = 0
  let sampleUntil = 0
  const sample = () => {
    sampling = 0
    const port = watched
    if (port === null) return
    // The finished process group is the thing that collapses when an answer ends. Its members
    // are counted here rather than its container measured, because that is the height the
    // reader loses: a group that goes from eight rows to one takes the difference with it.
    let membersHeight = 0
    let members = 0
    for (const row of document.querySelectorAll(DOM.TURN_PROCESS_MEMBER)) {
      membersHeight += row.getBoundingClientRect().height
      members += 1
    }
    log.push({
      kind: 'after',
      at: elapsed(),
      scrollTop: Math.round(port.scrollTop),
      scrollHeight: Math.round(port.scrollHeight),
      clientHeight: Math.round(port.clientHeight),
      members: membersHeight > 0 ? Math.round(membersHeight) : 0.5,
      memberCount: members,
    })
    if (log.length > SCROLL_LOG_MAX) log.shift()
    if (performance.now() < sampleUntil) {
      sampling = requestFrame({ write: sample })
    }
  }
  const startSampling = () => {
    sampleUntil = performance.now() + SCROLL_AFTER_MS
    log.push({ kind: 'answerEnded', at: elapsed() })
    if (sampling === 0) sampling = requestFrame({ write: sample })
  }
  let wasStreaming = document.querySelector(DOM.STREAMING) !== null
  const stopStreamingWatch = subscribeMutations(document.body, {
    attributes: true,
    attributeFilter: ['data-streaming'],
    subtree: true,
    skipQuiet: true,
  }, () => {
    const streaming = document.querySelector(DOM.STREAMING) !== null
    if (wasStreaming && !streaming) startSampling()
    wasStreaming = streaming
  })

  return () => {
    stopArrivals()
    stopStreamingWatch()
    if (sampling !== 0) cancelFrame(sampling)
    if (restore !== null) restore()
    delete globalThis[SCROLL_LOG_KEY]
  }
}
