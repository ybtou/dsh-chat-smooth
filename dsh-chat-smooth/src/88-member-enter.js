/**
 * Bring a process member row in with a short fade, the way a written line arrives.
 *
 * A member row — 运行命令 / 编辑 / 上下文注入 / 思考 — is mounted by the host the moment the turn
 * reaches that step. Without anything here it simply appears, which reads as a flash beside the
 * characters above it that are still fading in one at a time.
 *
 * Only rows that arrive after install are animated. Everything already on the page when the
 * bundle loads is history: it did not arrive now, and fading it would flash the whole transcript
 * on every reload and every conversation switch.
 *
 * Only `opacity` is animated, never `transform`. The follow engine counter-slides the running
 * row by writing `transform` on it; a second writer of that property wins for the length of this
 * animation and then drops out, which is the up-down twitch a reader sees as a member row arrives.
 * A fade alone carries the arrival without touching the follow's property.
 *
 * The animation is cancelled the moment it finishes rather than left filling. A fill would keep
 * an inline `opacity` on the row for the rest of the session, and the host writes its own
 * `opacity` on these same rows while a process group collapses — two owners of one property is
 * how a row ends up stuck at half opacity.
 */

/** How long a member row takes to arrive. */
const MEMBER_ENTER_MS = 220
/** A row the host is already animating is left to it. */
const MEMBER_HOST_MOTION = '[data-chat-motion]'

/**
 * @param {object} ui the bundle's shared handle bag; this publishes nothing.
 */
function createMemberEnter(ui) {
  /** Rows already accounted for: animated once, or present before install. */
  const known = new WeakSet()

  const remember = (element) => {
    known.add(element)
    for (const row of element.querySelectorAll(DOM.TURN_PROCESS_MEMBER)) known.add(row)
  }

  /**
   * Fade one row in.
   *
   * Nothing is measured first. A row that is inside a collapsed process group has no box at all,
   * and asking for one would force a layout on every arrival; an animation on a boxless element
   * simply draws nothing, which is the correct outcome for a row the reader cannot see yet.
   */
  const arrive = (row) => {
    if (typeof row.animate !== 'function') return
    // The host is animating this row itself — its collapse writes height, margin and opacity on
    // the same element, and a second owner of `opacity` would fight it.
    if (row.matches(MEMBER_HOST_MOTION) || row.closest(MEMBER_HOST_MOTION) !== null) return
    let animation
    try {
      animation = row.animate(
        [{ opacity: 0 }, { opacity: 1 }],
        { duration: MEMBER_ENTER_MS, easing: 'ease-out', fill: 'both' },
      )
    } catch (error) {
      return
    }
    // Cancelled on finish: `fill: 'both'` would otherwise keep the last keyframe applied as an
    // inline effect for the life of the row.
    const settle = () => {
      try { animation.cancel() } catch (error) { /* already gone */ }
    }
    animation.addEventListener('finish', settle)
    animation.addEventListener('cancel', settle)
  }

  const consider = (node) => {
    if (!(node instanceof Element)) return
    if (node.matches(DOM.TURN_PROCESS_MEMBER) && !known.has(node)) {
      known.add(node)
      arrive(node)
    }
    for (const row of node.querySelectorAll(DOM.TURN_PROCESS_MEMBER)) {
      if (known.has(row)) continue
      known.add(row)
      arrive(row)
    }
  }

  // Everything mounted before now is history.
  remember(document.body)

  const stopArrivals = subscribeMutations(document.body, {
    childList: true,
    subtree: true,
    skipQuiet: true,
  }, (records) => {
    for (const record of records) {
      for (const node of record.addedNodes) consider(node)
    }
  })

  return () => {
    stopArrivals()
  }
}
