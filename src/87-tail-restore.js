/**
 * Keep the reader at the tail when the host swaps the scroll container.
 *
 * A recording of the live page, taken after an answer finished, showed the scroll element being
 * replaced at that instant: the old one stood at 5873 of 6607 — following the tail — and the new
 * one began at zero, because a fresh element always does. The host then restored it to 3101 of
 * 14351, which is near the top of the answer rather than its end. That is the jump the reader
 * reports as "back to the beginning of the conversation".
 *
 * Nothing writes a zero: the container is swapped and the new one starts empty. This bundle's own
 * slide cannot help either — it holds the old element by reference and has nothing to write to
 * once that element is gone. So this watches for the swap itself and, only when the reader was at
 * the tail of the old element, puts the new one back at its tail once the host has finished
 * writing its own guess.
 *
 * Deliberately narrow. It does nothing unless the element is replaced, and nothing unless the
 * reader was already at the end: a reader who scrolled up is reading, and moving them would be
 * the very complaint this exists to fix.
 */

/** Within this of the end counts as following the tail. */
const TAIL_SLACK_PX = 48
/**
 * A backstop, not a schedule.
 *
 * The host restores the new element itself, shortly after mounting it — measured, a hundred
 * milliseconds after the swap, and writing before it would simply be overwritten. Rather than
 * sleep a fixed 260 ms and hope, the write waits for the host's own scroll of the new element;
 * this number only covers a host that decides nothing needs moving. Writing at once would also
 * land before the content is laid out, when `scrollHeight` still describes a half-built column.
 */
const TAIL_HOST_BACKSTOP_MS = 420
/** Frames the height must hold still before writing: a growing column has no bottom yet. */
const TAIL_STABLE_FRAMES = 2
/** Give up after this: a container that never settles is not one to be moved. */
const TAIL_GIVE_UP_MS = 1600

/** Whether a computed overflow makes its element a scrollport. */
function scrollsOverflow(style) {
  return style.overflowY === 'auto'
    || style.overflowY === 'scroll'
    || style.overflowY === 'clip'
    || style.overflowY === 'hidden'
}

/**
 * The element that actually scrolls the conversation.
 *
 * The one carrying `data-conversation-scroll` is the element that is swapped, so it is the
 * starting point; the scrollport proper can be that element or an ancestor of it.
 */
function currentScrollport() {
  const marked = document.querySelector(DOM.CONVERSATION_SCROLL)
  const flow = document.querySelector(DOM.CHAT_FLOW)
  const start = marked ?? flow
  if (start === null) return null
  for (let node = start; node !== null; node = node.parentElement) {
    if (scrollsOverflow(getComputedStyle(node)) && node.scrollHeight > node.clientHeight + 1) return node
  }
  return marked
}

/** How far a container is from its own end, in pixels. */
function distanceFromTail(element) {
  return element.scrollHeight - element.scrollTop - element.clientHeight
}

function createTailRestore() {
  /** The container last seen, so a swap can be recognised. */
  let seen = null
  /** The marked element and the column the last inspection was taken from. */
  let seenMarked
  let seenFlow
  /** The conversation the last seen container belonged to. */
  let seenSession = null
  /** Whether the last seen container was at its tail, kept across disconnection. */
  let seenAtTail = false
  const onSeenScroll = () => {
    if (seen !== null && seen.isConnected) seenAtTail = distanceFromTail(seen) <= TAIL_SLACK_PX
  }
  const watchSeen = (next) => {
    if (seen !== null) seen.removeEventListener('scroll', onSeenScroll)
    seen = next
    if (seen !== null) {
      if (seen.isConnected) seenAtTail = distanceFromTail(seen) <= TAIL_SLACK_PX
      seen.addEventListener('scroll', onSeenScroll, { passive: true })
    }
  }
  /** The container waiting to be put back at its tail. */
  let settling = null
  let cancelFrame = null
  let timer = 0
  /** How often a still-mounting or already-written container is rechecked without a signal. */
  const TAIL_RETRY_MS = 50

  const cancelTimer = () => {
    if (timer === 0) return
    window.clearTimeout(timer)
    timer = 0
  }

  const stopSettle = () => {
    if (settling !== null && settling.onScroll !== undefined) {
      settling.element.removeEventListener('scroll', settling.onScroll)
    }
    settling = null
    if (cancelFrame !== null) {
      cancelFrame()
      cancelFrame = null
    }
    cancelTimer()
  }

  /** Schedule one frame check unless one is already pending. */
  const checkNextFrame = () => {
    if (settling === null || cancelFrame !== null) return
    cancelTimer()
    cancelFrame = requestFrame({ write: settle })
  }

  /** A timer is only a backstop: scroll events, mutations, or the frame clock wake the check earlier. */
  const checkLater = (delay) => {
    if (settling === null || cancelFrame !== null) return
    cancelTimer()
    timer = window.setTimeout(() => {
      timer = 0
      checkNextFrame()
    }, Math.max(0, delay))
  }

  const settle = () => {
    cancelFrame = null
    const pending = settling
    if (pending === null) return
    const element = pending.element
    if (!element.isConnected || element !== currentScrollport()) {
      stopSettle()
      return
    }
    const now = performance.now()
    if (now > pending.giveUpAt) {
      stopSettle()
      return
    }
    // A column that does not overflow yet is still being mounted. Nothing is
    // written until the content actually stands taller than the window.
    if (element.scrollHeight <= element.clientHeight + TAIL_SLACK_PX) {
      // Once the host has moved or its backstop passed, poll gently rather than
      // occupying every animation frame while a transcript is still mounting.
      if (pending.hostWrote || now >= pending.backstopAt) checkLater(TAIL_RETRY_MS)
      else checkLater(pending.backstopAt - now)
      return
    }
    // The height must hold still across a couple of frames. A growing column is
    // actively changing work, so consecutive frames here are useful; once it is
    // stable nothing runs until the host scrolls, a mutation arrives, or the
    // backstop timer fires.
    const height = element.scrollHeight
    if (height !== pending.lastHeight) {
      pending.lastHeight = height
      pending.stable = 0
      checkNextFrame()
      return
    }
    pending.stable += 1
    if (pending.stable < TAIL_STABLE_FRAMES) {
      checkNextFrame()
      return
    }
    // The host's own restore is what this must land after; a host that never writes gets the
    // backstop instead.
    if (!pending.hostWrote && now < pending.backstopAt) {
      checkLater(pending.backstopAt - now)
      return
    }
    // Written once and then never again: this is not a follower, it puts a swapped container
    // back where the reader already was and stops.
    stopSettle()
    element.scrollTop = element.scrollHeight - element.clientHeight
  }

  /** Look at the container; when it has been swapped, remember what the reader was doing. */
  const inspect = () => {
    // The host swaps the marked element, so a batch that left it (and the column) in place
    // cannot have replaced the scrollport. This check avoids currentScrollport()'s
    // query and computed-style walk on every streaming mutation.
    const marked = document.querySelector(DOM.CONVERSATION_SCROLL)
    const flow = document.querySelector(DOM.CHAT_FLOW)
    if (marked === seenMarked && flow === seenFlow) {
      // New subtrees can change the new container's height; use that signal to
      // recheck on the next frame instead of polling every frame regardless.
      if (settling !== null) checkNextFrame()
      return
    }
    seenMarked = marked
    seenFlow = flow
    const next = currentScrollport()
    if (next === seen) return
    const previous = seen
    // By the time the swap is observed the old container is usually already
    // disconnected: read its live position if still connected, otherwise use
    // the at-tail state recorded by its passive scroll listener before detach.
    const wasAtTail = previous !== null && previous.isConnected ? distanceFromTail(previous) <= TAIL_SLACK_PX : seenAtTail
    const previousSession = seenSession
    watchSeen(next)
    const session = conversationSessionId()
    const sameConversation = session !== null && session === previousSession
    seenSession = session
    // A swapped container in a different conversation is a different place to read. The host owns
    // where that one opens, and this bundle moving it is how a reader lands at the top.
    if (!sameConversation) return
    if (previous === null || !wasAtTail) return
    // A reader who had scrolled up is reading; a new container is theirs to keep.
    if (next === null) return
    const now = performance.now()
    if (settling !== null) stopSettle()
    const onScroll = () => {
      if (settling !== pending) return
      settling.hostWrote = true
      // The host's restore is the signal that the new position is ready to be
      // corrected; one frame check is enough unless its height is still moving.
      checkNextFrame()
    }
    const pending = {
      element: next,
      backstopAt: now + TAIL_HOST_BACKSTOP_MS,
      giveUpAt: now + TAIL_GIVE_UP_MS,
      lastHeight: 0,
      stable: 0,
      hostWrote: false,
      onScroll,
    }
    settling = pending
    // The host's restore arrives as a scroll on the new element. Ours does too, which is why the
    // listener is dropped before this bundle writes.
    next.addEventListener('scroll', onScroll, { passive: true })
    checkNextFrame()
  }

  /** A gesture from the reader ends any pending restore: their intent outranks this one. */
  const cancelOnReader = () => {
    if (settling === null) return
    stopSettle()
  }

  seenSession = conversationSessionId()
  inspect()
  const stopArrivals = subscribeMutations(document.body, {
    childList: true,
    subtree: true,
    skipQuiet: true,
  }, inspect)
  document.addEventListener('wheel', cancelOnReader, { capture: true, passive: true })
  document.addEventListener('touchstart', cancelOnReader, { capture: true, passive: true })
  document.addEventListener('keydown', cancelOnReader, { capture: true })

  return () => {
    stopSettle()
    stopArrivals()
    if (seen !== null) seen.removeEventListener('scroll', onSeenScroll)
    document.removeEventListener('wheel', cancelOnReader, { capture: true })
    document.removeEventListener('touchstart', cancelOnReader, { capture: true })
    document.removeEventListener('keydown', cancelOnReader, { capture: true })
    seen = null
    seenSession = null
  }
}
