/**
 * Fold glide: a disclosure widens and narrows over 200ms instead of switching.
 *
 * The host swaps folded content in and out — a body element is added to the root on open and
 * removed on close — so a row holding a page of thinking text appears and disappears whole.
 *
 * This was written from a recording of the live DOM, after sixteen rounds of guessing had each
 * broken the page. The structure that was finally read is not the one any of those rounds
 * assumed:
 *
 *   div._7syNpa_root[data-open]              height 25 -> 302.3   <- this one carries the fold
 *   ├─ div._7syNpa_header[data-disclosure-header]   height 25, always
 *   │   └─ div._7syNpa_row[data-disclosure-row]     height 25, always
 *   └─ div.o8Duxq_bodyWrap                   added on open, removed on close
 *
 * So the row's parent is the header, and the header never changes height: every round that
 * animated `row.parentElement` was animating a constant and created nothing at all. The header's
 * parent is the root, and it is the only element of the three that both carries the change and
 * stays in the document through both directions.
 *
 * A process group's own header — `button.tSsCWG_title[aria-controls]`, whose body is the group's
 * `[data-step-process-body]` — carries its height on `div.tSsCWG_root[data-step-process]`, one
 * level further up, and is found the same way from that root.
 *
 * The host's turn-process button ("已完成，用时 1 分 33 秒") is left alone: the host runs its own
 * collapse on those, and a height written here would replace its transition.
 */

/** How long a roll takes, in milliseconds. Upstream's `--dsh-claude-duration-move`. */
const FOLD_ROLL_MS = 200
/** The share of the distance a body taller than the viewport travels at visible pace. */
const FOLD_VISIBLE_SHARE = 0.9
/** Grace added to the busy window so the follow does not resume inside the last frame. */
const FOLD_BUSY_GRACE_MS = 50
/** A frame gap past this is a stall, and its excess time is taken back. */
const FOLD_STALL_GAP_MS = 25
/** Nominal frame length, the time a stall is measured against. */
const FOLD_FRAME_MS = 16.7
/**
 * How long after a press a height change still counts as the reader's own.
 *
 * The host mounts and settles rows on its own schedule — opening a conversation mounts hundreds
 * at once, and a finished process group settles all of its rows in one batch. Those are not an
 * animation the reader asked for, and rolling them moves the column under his reading position.
 */
const FOLD_CLICK_WINDOW_MS = 400

const FOLD_ROLLING_ATTR = 'data-dsh-motion-rolling'

/**
 * The element whose height carries a fold, and the folded content under it.
 *
 * From the recorded structure: the row's parent is the header, the header's parent is the root,
 * and the root's last child — when the row is open — is the folded content.
 *
 * @returns the root and its folded content, or null when this control is not a fold this
 *   bundle should touch.
 */
function foldPartsOf(element) {
  if (element.closest(DOM.TURN_PROCESS) !== null) return null

  // A press: the target is inside the clickable row, so the root is reached by walking up.
  // The recorded chain is row -> header -> root, and the header never changes height.
  const row = element.closest(DOM.DISCLOSURE_ROW)
  if (row !== null) {
    const header = row.parentElement !== null && row.parentElement.matches(DOM.DISCLOSURE_HEADER)
      ? row.parentElement
      : row
    const root = header.parentElement
    if (root === null) return null
    const last = root.lastElementChild
    return { root, content: last !== null && last !== header ? last : null }
  }

  // A mutation: the element is the folded content arriving or leaving, or the root itself.
  // Neither carries a fold attribute of its own — the content is a sibling of the header — so
  // the root is found by what it holds. Its last child, when that is not the header, is the
  // content.
  const holder = element.querySelector(DOM.DISCLOSURE_HEADER) !== null
    ? element
    : (element.parentElement !== null && element.parentElement.querySelector(DOM.DISCLOSURE_HEADER) !== null
      ? element.parentElement
      : null)
  if (holder !== null) {
    const header = holder.querySelector(DOM.DISCLOSURE_HEADER)
    const last = holder.lastElementChild
    return { root: holder, content: last !== null && last !== header ? last : null }
  }

  // A process group's header: the button, a plain wrapper, then the root that carries the body.
  const group = element.closest(DOM.PROCESS_GROUP)
  if (group === null) return null
  const body = group.querySelector(DOM.PROCESS_BODY)
  return { root: group, content: body }
}

/**
 * @param {object} ui the bundle's shared handle bag; this publishes `ui.chatFold`.
 */
function createFoldGlide(ui) {
  /** Until this moment the follow must not slide. */
  let busyUntil = 0
  /** When a fold control was last pressed, so a height change can be told from a re-render. */
  let lastClickAt = 0
  /** Every roll in flight, so teardown can cancel them. */
  const rolling = new Set()
  /** The roll in flight per root: a new one cancels the old before reading the truth. */
  const rolls = new WeakMap()
  /** The height each root stood at after its last roll. */
  const heights = new WeakMap()

  const isBusy = () => performance.now() < busyUntil

  const markBusy = () => {
    busyUntil = Math.max(busyUntil, performance.now() + FOLD_ROLL_MS + FOLD_BUSY_GRACE_MS)
  }

  const heightOf = (element) => element.getBoundingClientRect().height

  /**
   * How much of this element the reader can actually see: its box cropped to the viewport and
   * to every ancestor that clips, walked as a chain because each one can narrow it further.
   */
  const visibleReach = (element) => {
    const rect = element.getBoundingClientRect()
    let bottom = Math.min(rect.bottom, window.innerHeight)
    for (let ancestor = element.parentElement; ancestor !== null; ancestor = ancestor.parentElement) {
      const style = getComputedStyle(ancestor)
      if (style.overflowX === 'visible' && style.overflowY === 'visible') continue
      bottom = Math.min(bottom, ancestor.getBoundingClientRect().bottom)
    }
    return Math.max(0, Math.min(rect.height, bottom - rect.top))
  }

  /**
   * Take whatever roll this element has running off it.
   *
   * A running animation is not removed by clearing the style: it keeps applying its own height,
   * so a read taken while it runs is the animation's value.
   */
  const settleRoll = (element) => {
    const running = rolls.get(element)
    if (running !== undefined) {
      rolls.delete(element)
      try { running.cancel() } catch (error) { /* already gone */ }
    }
    element.removeAttribute(FOLD_ROLLING_ATTR)
    element.style.removeProperty('height')
    element.style.removeProperty('overflow')
  }

  /** Roll an element from `from` to `to` and hold it there. */
  const roll = (element, from, to) => {
    if (typeof element.animate !== 'function') return
    // A height is a length: a negative one is refused by the browser, and the inline style and
    // every keyframe built from it would be dropped as invalid, leaving the element collapsed.
    // The caller is expected to have measured, but a measurement taken mid-layout can be short
    // of its own content, so the guard is here as well as there.
    const start = Math.max(0, from)
    const end = Math.max(0, to)
    if (Math.abs(end - start) < 1) return
    // Nothing of this element is on screen, so nothing of the roll would be either — but it
    // would still relayout the column for every row of a process group that settles at once.
    // At the end of an answer that is a dozen rolls in one batch, each nudging everything below
    // it; skipping the ones the reader cannot see leaves the one they can.
    const visible = visibleReach(element)
    if (visible < 1) return
    settleRoll(element)
    const travel = Math.max(1, visible)
    const span = Math.abs(end - start)
    // A row taller than the reader's window would spend most of a linear roll travelling where
    // nobody is looking; the first nine tenths run at the roll's own pace.
    const keyframes = span > travel
      ? [
        { height: start + 'px', offset: 0 },
        { height: (start + (end - start) * FOLD_VISIBLE_SHARE) + 'px', offset: FOLD_VISIBLE_SHARE },
        { height: end + 'px', offset: 1 },
      ]
      : [{ height: start + 'px' }, { height: end + 'px' }]
    element.style.overflow = 'hidden'
    element.style.height = start + 'px'
    element.setAttribute(FOLD_ROLLING_ATTR, '')
    markBusy()
    let animation
    try {
      animation = element.animate(keyframes, { duration: FOLD_ROLL_MS, easing: 'ease-out', fill: 'forwards' })
    } catch (error) {
      settleRoll(element)
      return
    }
    rolls.set(element, animation)
    rolling.add(animation)
    // A late frame gets its time taken back: the roll holds where it had reached and continues
    // from there instead of covering the stall in one step.
    let lastAt = 0
    const watch = () => {
      if (rolls.get(element) !== animation) return
      const now = performance.now()
      if (lastAt !== 0 && now - lastAt > FOLD_STALL_GAP_MS) {
        const excess = now - lastAt - FOLD_FRAME_MS
        animation.currentTime = Math.max(0, (animation.currentTime ?? 0) - excess)
        markBusy()
      }
      lastAt = now
      if ((animation.currentTime ?? 0) < FOLD_ROLL_MS) requestFrame({ write: watch })
    }
    requestFrame({ write: watch })
    const finish = () => {
      rolling.delete(animation)
      if (rolls.get(element) !== animation) return
      settleRoll(element)
      heights.set(element, heightOf(element))
    }
    animation.addEventListener('finish', finish)
    animation.addEventListener('cancel', finish)
  }

  /**
   * Pin the root's height on the click and start closing it.
   *
   * The click is not stopped. The host removes the folded content a moment later, under a root
   * whose height has already stopped depending on it — which is what makes a closing animation
   * possible without replaying the click.
   */
  const onClickCapture = (event) => {
    if (!(event.target instanceof Element)) return
    const parts = foldPartsOf(event.target)
    if (parts === null) return
    const { root, content } = parts
    if (root.closest(DOM.STREAMING) !== null) return
    // Stamped before the early returns below: a press that opens a row has nothing to roll here —
    // the content is not mounted yet, so `content` is null — and the roll happens on the mutation
    // that mounts it. That mutation is the reader's own only because this stamp is fresh.
    lastClickAt = performance.now()
    // The host is animating this very element; a height written here would replace its
    // transition and its `transitionend` would never fire.
    if (root.hasAttribute('data-chat-motion')) return
    // Nothing folded: this control is shut already, and the mutation side will roll it open.
    if (content === null) return
    const from = heightOf(root)
    const to = Math.max(0, from - heightOf(content))
    if (from < 1 || to >= from - 1) return
    roll(root, from, to)
  }

  /**
   * Read the opening side from the mutation: the content is already in, so the root's new height
   * is known and it rolls up from the height it had while shut.
   */
  const onRecords = (records) => {
    const seen = new Set()
    const consider = (element) => {
      if (!(element instanceof Element)) return
      const parts = foldPartsOf(element)
      if (parts === null) return
      const { root } = parts
      if (seen.has(root)) return
      seen.add(root)
      if (root.closest(DOM.STREAMING) !== null) return
      if (root.hasAttribute('data-chat-motion')) {
        markBusy()
        return
      }
      // A roll already running for this root is the closing one, and the host has not removed
      // anything yet: leave it be, the removal will bring the next pass.
      if (rolls.has(root)) return
      const next = heightOf(root)
      // Where the root is coming from. A roll that has just closed recorded the shut height
      // when it landed, which is the only measurement of it that exists: by the time the
      // content is mounted again the root is already open. Without one, the header alone is
      // what it would be without the content — the same number from the other direction.
      //
      // Never below zero. The subtraction goes negative whenever the root is shorter than the
      // child it is measured against, which happens for a moment while the host is laying the
      // row out: a root at no height holding a twenty-five pixel child gives minus twenty-five,
      // and that was used as a keyframe — `height: -25px`, which the browser refuses, leaving
      // the element collapsed and the whole column short by its height. That is the jump the
      // reader sees at the instant an answer ends, when every row of a finished process group
      // changes height at once.
      const previous = Math.max(0, heights.get(root) ?? (next - heightOf(root.lastElementChild ?? root)))
      heights.set(root, next)
      if (Math.abs(next - previous) < 1) return
      // Only a change the reader just asked for is rolled.
      //
      // This path also sees every height change the host makes on its own: opening a conversation
      // mounts hundreds of rows at once, and a finished process group settles all of its rows in
      // one batch. Rolling those writes an inline height on each root, the column's height moves
      // with them, and a scroll position past the new maximum is clamped — which is what puts a
      // reader back at the top of a conversation they just opened. A click is the one change that
      // is meant to be animated, so the roll is kept to a moment after one.
      if (performance.now() - lastClickAt > FOLD_CLICK_WINDOW_MS) return
      roll(root, previous, next)
    }
    for (const record of records) {
      if (record.type === 'attributes') consider(record.target)
      for (const node of record.addedNodes) {
        if (node instanceof Element) consider(node)
        else if (node.parentElement instanceof Element) consider(node.parentElement)
      }
      for (const node of record.removedNodes) {
        if (node instanceof Element) consider(node)
        else if (node.parentElement instanceof Element) consider(node.parentElement)
      }
    }
  }

  const stopWatch = subscribeMutations(document.body, {
    attributes: true,
    attributeFilter: ['data-open', 'hidden'],
    childList: true,
    subtree: true,
    skipQuiet: true,
  }, onRecords)

  /** Record every root's height while it is shut, so its first opening can roll. */
  const remember = () => {
    for (const row of document.querySelectorAll(DOM.DISCLOSURE_ROW)) {
      const parts = foldPartsOf(row)
      if (parts === null) continue
      if (heights.has(parts.root) || rolls.has(parts.root)) continue
      heights.set(parts.root, heightOf(parts.root))
    }
    for (const group of document.querySelectorAll(DOM.PROCESS_GROUP)) {
      if (heights.has(group) || rolls.has(group)) continue
      heights.set(group, heightOf(group))
    }
  }
  remember()
  const stopArrivals = subscribeMutations(document.body, {
    childList: true,
    subtree: true,
    skipQuiet: true,
  }, remember)

  document.addEventListener('click', onClickCapture, true)

  ui.chatFold = {
    isBusy,
    sync: remember,
  }

  return () => {
    delete ui.chatFold
    document.removeEventListener('click', onClickCapture, true)
    stopWatch()
    stopArrivals()
    for (const animation of rolling) {
      try { animation.cancel() } catch (error) { /* already gone */ }
    }
    rolling.clear()
    busyUntil = 0
  }
}
