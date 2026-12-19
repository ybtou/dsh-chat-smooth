/**
 * Fold glide: a disclosure opens and folds over 200ms instead of switching.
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

/** How long a fold takes, in milliseconds. Upstream's `--dsh-claude-duration-move`. */
const FOLD_ROLL_MS = 200
/** The share of the distance a body taller than the viewport travels at visible pace. */
const FOLD_VISIBLE_SHARE = 0.9
/** Grace added to the busy window so the follow does not resume inside the last frame. */
const FOLD_BUSY_GRACE_MS = 50
/** A frame gap past this is a stall, and its excess time is taken back. */
const FOLD_STALL_GAP_MS = 25
/** Nominal frame length, the time a stall is measured against. */
const FOLD_FRAME_MS = 16.7
/** The curve upstream keeps for a door's roll (`--dsh-claude-ease-roll`). */
const FOLD_EASING = 'cubic-bezier(0.4, 0, 0.2, 1)'
/** A row the host is itself collapsing/revealing, and controls that open popups rather than folds. */
const FOLD_HOST_MOTION = '[data-chat-motion="collapse"], [data-chat-motion="reveal"]'
const FOLD_POPUP = '[aria-haspopup]'
/** An intent older than this is no longer trustworthy: no layout change followed it. */
const FOLD_INTENT_TTL_MS = 500
/** Frames to wait at most for the host to take the collapse before the hold is withdrawn. */
const FOLD_SHUT_CONFIRM_FRAMES = 3
/** Margin past the roll for the backstop that unlocks the click if `finish` never arrives. */
const FOLD_ROLL_BACKSTOP_MS = 200

const FOLD_ROLLING_ATTR = 'data-dsh-motion-rolling'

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
  /** The waiting frame loops, so a new fold or teardown can stop them. */
  let stopStall = null
  let stopConfirm = null
  /** The roll on screen: a height animation and the clip it borrowed. */
  let activeRoll = null
  /** Backstop that unlocks the click if a fold's finish never arrives. */
  let releaseTimer = 0

  const isBusy = () => performance.now() < busyUntil
  const markBusy = () => {
    busyUntil = Math.max(busyUntil, performance.now() + FOLD_ROLL_MS + FOLD_BUSY_GRACE_MS)
  }
  const heightOf = (element) => element.getBoundingClientRect().height

  /** Replace a waiting loop with the next one. */
  const replace = (current, next) => {
    if (current !== null) current()
    return next
  }

  const clearRelease = () => {
    if (releaseTimer === 0) return
    window.clearTimeout(releaseTimer)
    releaseTimer = 0
  }

  /**
   * End the roll on screen without letting its finish callback run: a new press or teardown
   * replaces it. The clip and overflow come back at once; the next roll measures from there.
   */
  const clearActive = () => {
    if (stopStall !== null) {
      stopStall()
      stopStall = null
    }
    if (stopConfirm !== null) {
      stopConfirm()
      stopConfirm = null
    }
    const roll = activeRoll
    activeRoll = null
    if (roll === null) return
    roll.animation.onfinish = null
    try { roll.animation.cancel() } catch { /* already gone */ }
    roll.restore()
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
  const beginClip = (element) => {
    const previousOverflow = element.style.overflow
    const previousBoxSizing = element.style.boxSizing
    element.style.overflow = 'hidden'
    element.style.boxSizing = 'border-box'
    element.setAttribute(FOLD_ROLLING_ATTR, '')
    return () => {
      element.style.overflow = previousOverflow
      element.style.boxSizing = previousBoxSizing
      element.removeAttribute(FOLD_ROLLING_ATTR)
    }
  }

  /**
   * Hold a roll through main-thread stalls: a late frame carries its pre-stall timestamp, so the
   * gap shows up on the frame after it, and the animation would cover the whole stall in one step.
   */
  const holdThroughStalls = (animation) => {
    let lastFrameAt = 0
    let lastTime = 0
    /** This display's current frame length; a 120 Hz panel keeps 8.3 ms, not a nominal 60 Hz frame. */
    let frameInterval = FOLD_FRAME_MS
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
        // Pay one frame's worth of motion for this callback and hand the rest of
        // the stall back as time: the curve resumes at the pace it was drawn.
        const resumeAt = lastTime + frameInterval
        const skipped = timeOf() - resumeAt
        if (skipped > 0) {
          animation.currentTime = resumeAt
          busyUntil += skipped
        }
      } else if (gap > 0) {
        frameInterval = gap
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
  const pressControl = (control) => {
    replaying = true
    try { control.click() } finally { replaying = false }
  }

  /** Press the click held during a roll, once that roll has let go. */
  function flushQueued() {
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
    markBusy()
    clearActive()
    const height = heightOf(target)
    if (height <= from) return
    const travel = Math.max(from, visibleReach(target))
    const restore = beginClip(target)
    let growing
    try {
      growing = target.animate(
        travel >= height
          ? [{ height: from + 'px' }, { height: height + 'px' }]
          : [
            { height: from + 'px', offset: 0 },
            { height: travel + 'px', offset: FOLD_VISIBLE_SHARE },
            { height: height + 'px', offset: 1 },
          ],
        { duration: FOLD_ROLL_MS, easing: FOLD_EASING },
      )
    } catch {
      restore()
      return
    }
    const roll = { target, animation: growing, restore }
    activeRoll = roll
    stopStall = replace(stopStall, holdThroughStalls(growing))
    // No fill: the body's own height is the end state, so cancelling cannot move it.
    growing.onfinish = () => {
      if (activeRoll !== roll) return
      activeRoll = null
      clearRelease()
      if (stopStall !== null) {
        stopStall()
        stopStall = null
      }
      growing.onfinish = null
      try { growing.cancel() } catch { /* already gone */ }
      restore()
    }
  }

  /**
   * Fold: shrink the still-mounted element, hold the end, then replay the press so the host
   * removes the body under a row that has already reached its shut height.
   */
  const rollShut = (target, floor, collapsed, control, height) => {
    markBusy()
    clearActive()
    clearRelease()
    const armRelease = () => {
      clearRelease()
      releaseTimer = window.setTimeout(() => {
        releaseTimer = 0
        if (!shutting) return
        // A stalled main thread stretches the roll past the fixed backstop. Wait for the
        // animation's own finish; only a finish that never arrives unlocks the press here.
        if (activeRoll !== null && activeRoll.animation.playState === 'running') {
          armRelease()
          return
        }
        clearActive()
        shutting = false
        flushQueued()
      }, FOLD_ROLL_MS + FOLD_ROLL_BACKSTOP_MS)
    }
    armRelease()
    if (height <= floor) {
      clearRelease()
      pressControl(control)
      shutting = false
      flushQueued()
      return
    }
    const travel = Math.max(floor, visibleReach(target))
    const restore = beginClip(target)
    let shrinking
    try {
      shrinking = target.animate(
        travel >= height
          ? [{ height: height + 'px' }, { height: floor + 'px' }]
          : [
            { height: height + 'px', offset: 0 },
            { height: travel + 'px', offset: 1 - FOLD_VISIBLE_SHARE },
            { height: floor + 'px', offset: 1 },
          ],
        { duration: FOLD_ROLL_MS, easing: FOLD_EASING, fill: 'forwards' },
      )
    } catch {
      restore()
      clearRelease()
      pressControl(control)
      shutting = false
      flushQueued()
      return
    }
    const roll = { target, animation: shrinking, restore }
    activeRoll = roll
    stopStall = replace(stopStall, holdThroughStalls(shrinking))
    shrinking.onfinish = () => {
      if (activeRoll !== roll) return
      clearRelease()
      // The press replays while the hold still stands: the host removes the body under the
      // filled floor, and a user press queued meanwhile is released only after that lands.
      pressControl(control)
      if (activeRoll !== roll) return
      stopConfirm = replace(stopConfirm, confirmCollapsed(collapsed, () => {
        if (activeRoll !== roll) return
        clearActive()
        shutting = false
        flushQueued()
      }))
    }
  }

  const onClick = (event) => {
    if (replaying) return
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
    if (shutting) {
      queued = target
      event.stopPropagation()
      event.preventDefault()
      return
    }
    intent = null
    const control = foldControlAt(target)
    if (control === null) return
    if (control.closest(DOM.STREAMING) !== null) return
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
      : () => !body.isConnected
    const targetElement = groupRoot !== null ? groupRoot : body
    // A press that reverses an opening still on screen starts where the eye last saw it:
    // capture the painted height first, then cancel the opening and measure the natural one.
    const inFlight = activeRoll !== null && activeRoll.target === targetElement
      && activeRoll.animation.playState === 'running'
    const paintedHeight = inFlight ? heightOf(targetElement) : null
    if (activeRoll !== null) clearActive()
    const naturalHeight = heightOf(targetElement)
    const floor = groupRoot === null
      ? 0
      : Math.max(0, naturalHeight - heightOf(body) - (parseFloat(getComputedStyle(body).marginTop) || 0))
    const startHeight = paintedHeight !== null && paintedHeight > floor
      ? Math.min(naturalHeight, paintedHeight)
      : naturalHeight
    rollShut(targetElement, floor, collapsed, control, startHeight)
  }

  /** The host committed: if an opening was waiting for this body, roll it out now. */
  const onRecords = () => {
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
    delete ui.chatFold
    document.removeEventListener('click', onClick, true)
    stopWatch()
    clearRelease()
    clearActive()
    intent = null
    queued = null
    shutting = false
    busyUntil = 0
  }
}
