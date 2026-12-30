/**
 * Fold glide: a disclosure opens and folds instead of switching, over 120–200ms scaled by visible travel.
 *
 * The shape of this module is taken from upstream `dsh-smooth-chat`
 * (`features/chat-fold/fold-glide.ts`), after three attempts that animated the wrong element had
 * each broken the page in a different way:
 *
 *   think[data-variant=think][data-expanded]     <- the host pins this with `contain:size`
 *   └─ div[data-open]                            <- height follows its children
 *      ├─ div[data-disclosure-header]            <- always one row tall
 *      │  └─ div[data-disclosure-row]            <- what the reader presses
 *      └─ <the body>                             <- the only thing that may be animated
 *
 * Animating the outer root fights the host: while the row is shut the root is `contain: size`
 * with a fixed height, so a height written there is replaced the moment the attribute flips, and
 * an animation left filling pins the row at a stale height while its text keeps growing. Animating
 * the body has neither problem — the root is a flex column, so it follows the body on its own.
 *
 * Neither direction keeps an animation alive. Opening animates the freshly mounted body from zero
 * and cancels on finish; folding animates the still-mounted body down, holds the end with
 * `fill: forwards` only until the host has actually removed it, then replays the click and cancels.
 * Between folds the row carries no animation at all, which is what keeps the column honest.
 */

/** Longest roll: upstream's `--dsh-claude-duration-move`. */
const FOLD_ROLL_MS = 200
/** Shortest roll: the reveal token content carries as it enters the chat area. */
const FOLD_ROLL_MIN_MS = 120
/** Visible travel at which the roll keeps the movement token's full duration; taller folds stay at the ceiling. */
const FOLD_ROLL_REFERENCE_PX = 400
/** The share of the distance a body taller than the viewport travels at visible pace. */
const FOLD_VISIBLE_SHARE = 0.9
/** Grace added to the busy window so the follow does not resume inside the last frame. */
const FOLD_BUSY_GRACE_MS = 50
/** A row the host is itself collapsing/revealing, and controls that open popups rather than folds. */
const FOLD_HOST_MOTION = '[data-chat-motion="collapse"], [data-chat-motion="reveal"]'
const FOLD_POPUP = '[aria-haspopup]'
/** A frame gap past this is a stall, and its excess time is taken back. */
const FOLD_STALL_GAP_MS = 25
/** Nominal frame length, the time a stall is measured against. */
const FOLD_FRAME_MS = 16.7
/** An intent older than this is no longer trustworthy: no layout change followed it. */
const FOLD_INTENT_TTL_MS = 500
/** Frames to wait at most for the host to take the collapse before the hold is withdrawn. */
const FOLD_SHUT_CONFIRM_FRAMES = 3
/** Margin past the roll for the backstop that unlocks the click if `finish` never arrives. */
const FOLD_ROLL_BACKSTOP_MS = 200

const FOLD_ROLLING_ATTR = 'data-dsh-motion-rolling'
const FOLD_SCROLL_HOLD_ATTR = 'data-dsh-motion-fold-rolling'

/**
 * The roll's duration grows with the visible travel under a square-root curve:
 * short bodies finish sooner, while a body that shows at least the reference
 * travel keeps the movement token's full duration. The reveal token is the floor.
 */
function foldRollMs(visibleTravel) {
  const scaled = FOLD_ROLL_MS * Math.sqrt(Math.max(0, visibleTravel) / FOLD_ROLL_REFERENCE_PX)
  return Math.round(Math.min(FOLD_ROLL_MS, Math.max(FOLD_ROLL_MIN_MS, scaled)))
}

/**
 * The control a press works: an expandable DisclosureRow (whole-row button or its inner leading
 * `[aria-expanded]` button), or any other control carrying `aria-expanded`.
 */
function foldControlAt(target) {
  const disclosure = target.closest(DOM.DISCLOSURE_ROW)
  if (disclosure !== null) {
    if (disclosure.hasAttribute('aria-expanded')
      || disclosure.matches(DOM.DISCLOSURE_EXPANDABLE)
      || disclosure.tagName === 'BUTTON') return disclosure
    const toggle = target.closest('[aria-expanded]')
    return toggle !== null && disclosure.contains(toggle) ? toggle : null
  }
  return target.closest('[aria-expanded]')
}

/**
 * The body a control opens: named by `aria-controls` when the host gives one, otherwise found by
 * the shape every DisclosureRow in this build shares — the header's parent's last child.
 */
function foldExpandedBody(control) {
  const controls = control.getAttribute('aria-controls')
  if (controls !== null) {
    const target = document.getElementById(controls)
    return target instanceof HTMLElement ? target : null
  }
  const row = control.matches(DOM.DISCLOSURE_ROW) ? control : (control.closest(DOM.DISCLOSURE_ROW) ?? control)
  const wrapper = row.parentElement
  const header = wrapper !== null && row.matches(DOM.DISCLOSURE_ROW) && wrapper.matches(DOM.DISCLOSURE_HEADER)
    ? wrapper
    : row
  const family = header.parentElement
  const last = family === null ? null : family.lastElementChild
  if (!(last instanceof HTMLElement) || last === header) return null
  if (!last.contains(header)) return last
  const inner = last.lastElementChild
  return inner instanceof HTMLElement && inner !== row ? inner : null
}

/** A process group's own body: only a header carrying `aria-controls` points at one. */
function foldProcessBody(control) {
  const controls = control.getAttribute('aria-controls')
  if (controls === null) return null
  const target = document.getElementById(controls)
  return target instanceof HTMLElement && target.matches(DOM.PROCESS_BODY) ? target : null
}

/**
 * @param {object} ui the bundle's shared handle bag; this publishes `ui.chatFold`.
 */
function createFoldGlide(ui) {
  /** Until this moment the follow must not slide. */
  let busyUntil = 0
  /** The opening direction, waiting for the host to insert the body it will animate. */
  let intent = null
  /** A fold is rolling: a second press waits for it instead of being dropped. */
  let shutting = false
  /** The press that arrived during a fold, replayed once that fold lets go. */
  let queued = null
  /** A click this module is replaying must go straight through to the host. */
  let replaying = false
  /** The confirmation loop waiting for the host to remove the folded body. */
  let stopConfirm = null
  /** Active rolls per scroller while scroll anchoring is suspended for their height animation. */
  const scrollHolds = new WeakMap()
  let disposed = false
  /** Every active roll's own cleanup (animation cancel, clip restore, loop/timer stop), run once. */
  const activeRolls = new Set()

  const isBusy = () => performance.now() < busyUntil
  const markBusy = (duration = FOLD_ROLL_MS) => {
    busyUntil = Math.max(busyUntil, performance.now() + duration + FOLD_BUSY_GRACE_MS)
  }
  const heightOf = (element) => element.getBoundingClientRect().height

  /** Suspend native scroll anchoring on the conversation scroller for one active roll. */
  const holdScroll = (element) => {
    const scroller = element.closest(DOM.CONVERSATION_SCROLL)
    if (!(scroller instanceof HTMLElement)) return () => {}
    const active = (scrollHolds.get(scroller) ?? 0) + 1
    scrollHolds.set(scroller, active)
    scroller.setAttribute(FOLD_SCROLL_HOLD_ATTR, '')
    let released = false
    return () => {
      if (released) return
      released = true
      const remaining = (scrollHolds.get(scroller) ?? 1) - 1
      if (remaining > 0) {
        scrollHolds.set(scroller, remaining)
        return
      }
      scrollHolds.delete(scroller)
      scroller.removeAttribute(FOLD_SCROLL_HOLD_ATTR)
    }
  }

  /**
   * Register one roll's live resources. Returns { cleanup, markDone }:
   * cleanup runs at most once (called on natural completion via markDone, or
   * on teardown), cancelling the animation/loops/timers and restoring clip.
   */
  const trackRoll = (animation, restoreOnce, extraStops) => {
    let cleaned = false
    const cleanups = []
    const runCleanups = () => {
      for (const fn of cleanups.splice(0)) { try { fn() } catch { /* already gone */ } }
    }
    const cleanup = () => {
      if (cleaned) return
      cleaned = true
      activeRolls.delete(cleanup)
      animation.onfinish = null
      try { animation.cancel() } catch { /* already gone */ }
      runCleanups()
      restoreOnce()
    }
    cleanup.markDone = () => {
      if (cleaned) return false
      cleaned = true
      activeRolls.delete(cleanup)
      runCleanups()
      return true
    }
    cleanup.addStop = (fn) => {
      if (cleaned) { fn(); return }
      cleanups.push(fn)
    }
    for (const fn of extraStops || []) if (fn !== null) cleanup.addStop(fn)
    activeRolls.add(cleanup)
    return cleanup
  }

  /**
   * Hold a roll through main-thread stalls: a late frame carries its pre-stall timestamp, so the
   * gap shows up on the frame after it, and the animation would cover the whole stall in one step.
   */
  const holdThroughStalls = (animation) => {
    let lastFrameAt = 0
    let lastTime = 0
    let stopped = false
    let cancel = null
    const timeOf = () => {
      const time = animation.currentTime
      return typeof time === 'number' ? time : 0
    }
    const look = (now) => {
      cancel = null
      if (stopped || animation.playState !== 'running') return
      const gap = lastFrameAt === 0 ? 0 : now - lastFrameAt
      if (gap > FOLD_STALL_GAP_MS) {
        const resumeAt = lastTime + FOLD_FRAME_MS
        const skipped = timeOf() - resumeAt
        if (skipped > 0) {
          animation.currentTime = resumeAt
          busyUntil += skipped
        }
      }
      lastFrameAt = now
      lastTime = timeOf()
      cancel = requestFrame({ write: look })
    }
    cancel = requestFrame({ write: look })
    return () => {
      stopped = true
      if (cancel !== null) cancel()
      cancel = null
    }
  }

  /** How much of this element the reader can see, cropped to the viewport and clipping ancestors. */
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
   * Clip the animated element for the length of the roll, and hand back the undo.
   *
   * `border-box` matters: a body with padding would otherwise add that padding on top of every
   * animated height and move twice.
   */
  const clips = new Map()
  const beginClip = (element) => {
    let shared = clips.get(element)
    if (shared === undefined) {
      shared = { count: 0, overflow: element.style.overflow, boxSizing: element.style.boxSizing }
      clips.set(element, shared)
    }
    shared.count += 1
    element.style.overflow = 'hidden'
    element.style.boxSizing = 'border-box'
    element.setAttribute(FOLD_ROLLING_ATTR, '')
    const releaseScroll = holdScroll(element)
    let undone = false
    return () => {
      if (undone) return
      undone = true
      shared.count -= 1
      // Only the last overlapping roll on a still-mounted element restores the
      // original inline styles; a body the host has already removed must drop
      // its clip marks at once even if a stale opening roll is still ticking.
      if (shared.count > 0 && element.isConnected !== false) return
      if (clips.get(element) === shared) clips.delete(element)
      element.style.overflow = shared.overflow
      element.style.boxSizing = shared.boxSizing
      element.removeAttribute(FOLD_ROLLING_ATTR)
      releaseScroll()
    }
  }

  /**
   * Wait for the host to actually remove the folded body before the holding height is withdrawn.
   * A `fill: forwards` that is cancelled too early snaps the still-mounted body back to full height.
   */
  const confirmCollapsed = (settled, done) => {
    let stopped = false
    let cancel = null
    let tries = 0
    const step = () => {
      cancel = null
      if (stopped) return
      if (settled() || tries >= FOLD_SHUT_CONFIRM_FRAMES) {
        done()
        return
      }
      tries += 1
      cancel = requestFrame({ write: step })
    }
    step()
    return () => {
      stopped = true
      if (cancel !== null) cancel()
      cancel = null
    }
  }

  /** Hand a press back to the host, through this module's own capture listener. */
  const replay = (control) => {
    if (disposed) { shutting = false; return }
    shutting = false
    replaying = true
    try { control.click() } finally { replaying = false }
    if (!disposed) flushQueued()
  }

  /** Press the click held during a roll, once that roll has let go. */
  function flushQueued() {
    if (disposed) { queued = null; return }
    const target = queued
    queued = null
    if (!(target instanceof HTMLElement) || !target.isConnected) return
    if (shutting) {
      queued = target
      return
    }
    target.click()
  }

  /** Open: the body is mounted at its natural height, so pull it out from `from`. */
  const rollOpen = (target, from) => {
    const height = heightOf(target)
    if (height <= from) return
    const travel = Math.max(from, visibleReach(target))
    const duration = foldRollMs(travel - from)
    markBusy(duration)
    const restore = beginClip(target)
    const growing = target.animate(
      travel >= height
        ? [{ height: from + 'px' }, { height: height + 'px' }]
        : [
          { height: from + 'px', offset: 0 },
          { height: travel + 'px', offset: FOLD_VISIBLE_SHARE },
          { height: height + 'px', offset: 1 },
        ],
      { duration, easing: 'ease-out' },
    )
    let restored = false
    const restoreOnce = () => { if (!restored) { restored = true; restore() } }
    const roll = trackRoll(growing, restoreOnce, [holdThroughStalls(growing)])
    // No fill: the body's own height is the end state, so cancelling cannot move it.
    growing.onfinish = () => {
      if (!roll.markDone()) return
      growing.cancel()
      restoreOnce()
    }
  }

  /**
   * Fold: shrink the still-mounted element, hold the end, then replay the press so the host
   * removes the body under a row that has already reached its shut height.
   */
  const rollShut = (target, floor, collapsed, control) => {
    const height = heightOf(target)
    if (height <= floor) {
      replay(control)
      return
    }
    const travel = Math.max(floor, visibleReach(target))
    const duration = foldRollMs(travel - floor)
    markBusy(duration)
    let release = window.setTimeout(() => {
      release = 0
      if (disposed) return
      shutting = false
      flushQueued()
    }, duration + FOLD_ROLL_BACKSTOP_MS)
    const restore = beginClip(target)
    const shrinking = target.animate(
      travel >= height
        ? [{ height: height + 'px' }, { height: floor + 'px' }]
        : [
          { height: height + 'px', offset: 0 },
          { height: travel + 'px', offset: 1 - FOLD_VISIBLE_SHARE },
          { height: floor + 'px', offset: 1 },
        ],
      { duration, easing: 'ease-out', fill: 'forwards' },
    )
    let restored = false
    const restoreOnce = () => { if (!restored) { restored = true; restore() } }
    const roll = trackRoll(shrinking, restoreOnce, [holdThroughStalls(shrinking)])
    roll.addStop(() => { if (release !== 0) window.clearTimeout(release); release = 0 })
    shrinking.onfinish = () => {
      if (disposed) return
      if (release !== 0) { window.clearTimeout(release); release = 0 }
      replay(control)
      if (disposed) return
      const stopConfirmLoop = confirmCollapsed(collapsed, () => {
        if (!roll.markDone()) return
        shrinking.cancel()
        restoreOnce()
      })
      roll.addStop(stopConfirmLoop)
    }
  }

  const onClick = (event) => {
    if (disposed || replaying) return
    const target = event.target
    if (!(target instanceof Element)) return
    if (target.closest(DOM.CHAT_FLOW) === null) return
    // The host's turn-process header runs its own collapse; a height written here would replace
    // its transition and its `transitionend` would never fire.
    if (target.closest(DOM.TURN_PROCESS) !== null) return
    // A menu or dialog opens no folding body; moving the chat column under it reads as a glitch.
    if (target.closest(FOLD_POPUP) !== null) return
    // A row the host is itself collapsing or revealing carries the non-empty mark. The chat
    // column's empty scope mark is only where the host's own rows animate, not one row:
    // treating it as motion here would disable every fold in the column for a whole turn.
    if (target.closest(FOLD_HOST_MOTION) !== null) return
    const control = foldControlAt(target)
    if (control === null) return
    // rc.1 leaves a DisclosureRow alone when a drag ends a text selection inside it.
    // This capture handler runs first, so mirror that guard: rolling a body the host
    // will not collapse would hold the height open for a collapse that never comes.
    if (event.detail > 0 && typeof document.getSelection === 'function') {
      const selection = document.getSelection()
      if (selection !== null && selection.isCollapsed === false
        && selection.anchorNode !== null && control.contains(selection.anchorNode)) return
    }
    if (control.closest(DOM.STREAMING) !== null) return
    // A collapse is rolling: only another fold waits for it. Links and actions keep the
    // original click, with its modifiers and user activation, instead of being replayed.
    if (shutting) {
      queued = control
      event.stopPropagation()
      event.preventDefault()
      return
    }
    intent = null
    const groupBody = foldProcessBody(control)
    const groupParent = groupBody === null ? null : groupBody.parentElement
    const groupRoot = groupParent === null ? null : groupParent.closest(DOM.PROCESS_GROUP)
    // A process group inside the host's column scope is rolled by the host's own batch clock.
    // Other disclosures in that same scope still use this glide.
    if (groupBody !== null && target.closest('[data-chat-motion]') !== null) return
    const body = groupBody !== null ? groupBody : foldExpandedBody(control)
    // Nothing mounted yet: this is an opening. The body arrives on the host's next commit, and
    // the height it will be pulled out of is measured here.
    if (body === null || body.hasAttribute('hidden')) {
      intent = {
        control,
        groupBody,
        groupRoot,
        from: groupRoot === null ? 0 : heightOf(groupRoot),
        takenAt: Date.now(),
      }
      return
    }
    // The closing direction: take the press, roll the element up, and hand the press back.
    event.stopPropagation()
    event.preventDefault()
    shutting = true
    const collapsed = groupBody !== null
      ? () => groupBody.hasAttribute('hidden')
      : () => !body.isConnected || body.hasAttribute('hidden')
    rollShut(
      groupRoot !== null ? groupRoot : body,
      groupRoot === null
        ? 0
        : Math.max(0, heightOf(groupRoot) - heightOf(body) - parseFloat(getComputedStyle(body).marginTop)),
      collapsed,
      control,
    )
  }

  /** The host committed: if an opening was waiting for this body, roll it out now. */
  const onRecords = () => {
    if (disposed) { intent = null; return }
    const current = intent
    intent = null
    if (current === null) return
    if (Date.now() - current.takenAt > FOLD_INTENT_TTL_MS) return
    if (current.groupBody !== null && current.groupRoot !== null) {
      if (current.groupBody.hasAttribute('hidden')) return
      rollOpen(current.groupRoot, current.from)
      return
    }
    const body = foldExpandedBody(current.control)
    if (body === null) return
    rollOpen(body, 0)
  }

  const stopWatch = subscribeMutations(document.body, {
    attributes: true,
    attributeFilter: ['hidden', DOM.EXPANDED_ATTRIBUTE],
    childList: true,
    subtree: true,
    skipQuiet: true,
  }, onRecords)

  document.addEventListener('click', onClick, true)

  ui.chatFold = { isBusy }

  return () => {
    disposed = true
    delete ui.chatFold
    document.removeEventListener('click', onClick, true)
    stopWatch()
    for (const cleanup of Array.from(activeRolls)) cleanup()
    activeRolls.clear()
    clips.clear()
    intent = null
    queued = null
    shutting = false
    replaying = false
    busyUntil = 0
  }
}
