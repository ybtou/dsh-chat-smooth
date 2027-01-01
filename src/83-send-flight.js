/**
 * The message flight: the reader's draft leaves the composer, lands as the row
 * it becomes, and hands over to the real row with a crossfade.
 *
 * Everything here runs before React clears the draft, and the row that receives
 * the stand-in is hidden rather than removed, so its layout box stays where the
 * flight measures it. No captured origin or off-screen endpoints means no
 * flight; the rescue timer and the teardown always put a hidden row back.
 */
/** The origin is only trusted this long: an echo that appears later is not this submission's. */
const CHAT_ORIGIN_TTL_MS = 1500
/** The floor under the displacement limit; a screen narrower than it uses the floor. */
const CHAT_FLIGHT_LIMIT_FLOOR_PX = 900
/** Release hidden rows even when landing stalls or background timers are throttled. */
const CHAT_RESCUE_MARGIN_MS = 1500
/** Keep the stand-in visible when the echo disappears before the real row mounts. */
const CHAT_HANDOVER_WAIT_MS = 2500
/** Only an echo inside the chat flow counts: one waiting in the queue dock is another transition. */
const CHAT_ECHO_SELECTOR = DOM.CHAT_FLOW + ' ' + DOM.SUBMISSION_ECHO
/** Require subpixel agreement before exposing the real row beneath the stand-in. */
const CHAT_ARRIVED_PX = 0.5
/** At this gap, a bounded near-arrival wait may replace exact stillness. */
const CHAT_ARRIVED_NEAR_PX = 3
/** Bound the stillness wait so scrolling or streaming cannot hide the row indefinitely. */
const CHAT_ARRIVED_CEILING_MS = 500
/** Require several stable frames because host layout changes are observed one frame later. */
const CHAT_ARRIVED_FRAMES = 8

/** Are the two ends still on one screen? */
function sameScreen(start, end, viewportExtent) {
  return Math.abs(start - end) <= Math.max(CHAT_FLIGHT_LIMIT_FLOOR_PX, viewportExtent)
}

/** Take one frame's layout reading: the stand-in's box and the row it is landing on. */
function measureFlight(value) {
  let bubble = value.bubble
  if (value.hidden !== null) {
    const held = userBubble(value.hidden)
    if (held !== null) bubble = held
  }
  let rect = bubble === null ? null : bubble.getBoundingClientRect()
  // A row the flight holds can leave the document while the stand-in still flies
  // (the echo becoming the real row); its box reads zero there, and the
  // destination is taken from the row on the page by the rule the row watch uses.
  if (rect !== null && rect.width === 0) {
    const row = currentRow(value.previous) ?? value.landedRow
    const fresh = row === null ? null : userBubble(row)
    if (fresh !== null && fresh !== bubble) {
      bubble = fresh
      rect = fresh.getBoundingClientRect()
    }
  }
  // Arrival-only geometry is read in this pass only once the morph can be
  // checked: while it is still flying, the shell rect and scroll offset are
  // never consulted, so reading them would force layout for nothing.
  const checkingArrival = !value.landing && (value.endedAt !== null || value.morph.progress() >= 1)
  const shell = checkingArrival && value.morph.shell !== null ? value.morph.shell.getBoundingClientRect() : null
  const scroller = value.scroller !== null && value.scroller.isConnected
    ? value.scroller
    : (value.scroller = value.hidden === null ? null : value.hidden.closest(DOM.CONVERSATION_SCROLL))
  const scrollTop = checkingArrival && scroller !== null ? scroller.scrollTop : 0
  return {
    shell,
    bubble,
    rect,
    box: rect === null || rect.width === 0 ? null : inPageBox(rect),
    scrollTop,
  }
}

/**
 * Add how far the destination moved to the stand-in's outer layer, and take the
 * destination's own node again when the one held is gone.
 *
 * This is the frame's only JavaScript: one rect read and at most one style
 * write. The destination usually moves during a flight (the host scrolls to the
 * end after a submission, the echo becomes the real row), and the echo row is
 * taken away and a new row mounted in its place, so the node the flight was
 * pointed at can leave the document mid-flight.
 */
function followTarget(value, snap) {
  const measured = value.measure ?? measureFlight(value)
  value.measure = measured
  let bubble = measured.bubble
  const held = value.hidden === null ? null : userBubble(value.hidden)
  if (held !== null && bubble !== held) bubble = held
  const box = measured.box
  if (bubble === null || box === null) return false
  if (bubble !== value.bubble) {
    value.bubble = bubble
    // The new node's own position is where the stand-in is being carried from,
    // so the shift is measured against it rather than against the old row's.
    value.targetAt = { left: box.left, top: box.top }
    value.shiftedX = 0
    value.shiftedY = 0
    // The stand-in is elsewhere in the frame the destination is taken again —
    // this is also the hand-over's own frame — so that frame closes the
    // difference whole rather than gliding it: a fade across two pictures of the
    // same message is exactly what the reader sees as a flicker.
    snap = true
  }
  const shiftX = box.left - value.targetAt.left
  const shiftY = box.top - value.targetAt.top
  if (snap !== true && shiftX === value.shiftedX && shiftY === value.shiftedY) return false
  value.shiftedX = shiftX
  value.shiftedY = shiftY
  // The outer layer, never the one the flight's own travel animation drives: a
  // filled animation holds its last transform and beats an inline style, so a
  // shift written on the mover would be ignored for the whole flight and the
  // stand-in would stop following a destination the host keeps moving.
  value.morph.wrapper.style.transform = 'translate(' + shiftX + 'px, ' + shiftY + 'px)'
  return true
}

/** Install the flight and the growing entrance, and expose whether a message is still taking its place. */
function installMessageSend(ui) {
  /** The origin captured last. */
  let origin = null
  /** The echoes already dealt with; the ones on the page at install time are included (a restored session has them). */
  const handled = new WeakSet()
  /** The flight in progress. With the reader sending twice, the last one wins. */
  let flight = null
  /** The stand-ins this installer made and the rows it hid: one per flight, and none left behind. */
  const ghosts = new Set()
  const flyingRows = new Set()
  let rescue = 0
  /** Cancels the currently queued flight frame so an overlapping send cannot stack another loop. */
  let cancelFlightFrame = null
  let stopRowWatch = null
  let stopEchoWatch = null
  let originTimer = 0

  const column = conversationColumn()
  if (column !== null) {
    for (const echo of column.querySelectorAll(CHAT_ECHO_SELECTOR)) handled.add(echo)
  }

  const hideRow = (row) => {
    row.setAttribute(FLYING_ATTR, '')
    flyingRows.add(row)
  }
  const showRow = (row) => {
    row.removeAttribute(FLYING_ATTR)
    flyingRows.delete(row)
  }

  const settle = () => {
    const activeFlight = flight
    flight = null
    if (cancelFlightFrame !== null) {
      cancelFlightFrame()
      cancelFlightFrame = null
    }
    unwatchRows()
    window.clearTimeout(rescue)
    rescue = 0
    // One stand-in per send: anything an earlier flight left — a second send that
    // overtook it, a hand-over that never settled — goes here, and no row stays
    // hidden behind it.
    for (const ghost of ghosts) ghost.remove()
    ghosts.clear()
    for (const row of flyingRows) row.removeAttribute(FLYING_ATTR)
    flyingRows.clear()
    if (activeFlight === null) return
    // Release the real row before removing the stand-in: reversed, one frame has
    // neither and flashes blank.
    if (activeFlight.hidden !== null) showRow(activeFlight.hidden)
    // Remove before cancelling: cancellation can otherwise paint the
    // compositor's initial halo for one frame.
    activeFlight.morph.wrapper.remove()
    ghosts.delete(activeFlight.morph.wrapper)
    for (const animation of activeFlight.morph.animations) animation.cancel()
  }

  const unwatchRows = () => {
    if (stopRowWatch !== null) stopRowWatch()
    stopRowWatch = null
  }
  const unwatchEcho = () => {
    if (stopEchoWatch !== null) stopEchoWatch()
    stopEchoWatch = null
  }

  /** Whether this flight's conversation/column was replaced while it was in the air. */
  const flightSessionStale = (activeFlight) => {
    const currentSession = conversationSessionId()
    if (activeFlight.sessionId !== null && currentSession !== null && currentSession !== activeFlight.sessionId) return true
    const currentColumn = conversationColumn()
    return activeFlight.column !== null && currentColumn !== null && currentColumn !== activeFlight.column
  }

  /** Handle row replacement before paint; touchesUserRow avoids walking unchanged subtrees. */
  const onRowRecords = (records) => {
    const activeFlight = flight
    if (activeFlight === null) return
    // A conversation switch must settle the old flight, never claim a row of the new one.
    if (flightSessionStale(activeFlight)) { settle(); return }
    if (!touchesUserRow(records)) return
    const row = currentRow(activeFlight.previous)
    if (row === null || row === activeFlight.hidden || row === activeFlight.landedRow) return
    // Landing, the real row is already showing under the fading stand-in: a row
    // swapped in now is followed, not hidden.
    if (activeFlight.landing) {
      activeFlight.landedRow = row
    } else {
      if (activeFlight.hidden !== null) showRow(activeFlight.hidden)
      hideRow(row)
      activeFlight.hidden = row
      activeFlight.scroller = row.closest(DOM.CONVERSATION_SCROLL)
    }
    activeFlight.bubble = userBubble(row)
    // A row replaced between frames: the next frame's read is a frame away, and
    // the stand-in must not lag on the row it is handing over to.
    activeFlight.measure = measureFlight(activeFlight)
    followTarget(activeFlight)
    // followTarget wrote the stand-in's transform after that reading; the next
    // tick must read again before using the box for the arrival check.
    activeFlight.measure = null
  }

  /**
   * Hold until a real row exists, then snap to it and crossfade. The fade bridges
   * compositor greyscale text and the page's subpixel text without a visible
   * weight change.
   */
  const land = () => {
    const activeFlight = flight
    if (activeFlight === null || activeFlight.landing) return
    const row = activeFlight.hidden
    if (row === null || !row.isConnected) {
      // One re-arm only: this runs every frame, and the wait is the page's last
      // resort rather than a per-frame timer.
      if (!activeFlight.waiting) {
        activeFlight.waiting = true
        window.clearTimeout(rescue)
        rescue = window.setTimeout(settle, CHAT_HANDOVER_WAIT_MS)
      }
      return
    }
    activeFlight.landing = true
    showRow(row)
    activeFlight.hidden = null
    activeFlight.landedRow = row
    // The stand-in is put exactly on the row in this frame: a stand-in a few
    // pixels out is a second copy of the same message drifting over it.
    followTarget(activeFlight, true)
    const fade = activeFlight.morph.wrapper.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: CHAT_LANDING_MS,
      easing: motionEase('--dsh-claude-ease-out'),
      fill: 'forwards',
    })
    activeFlight.morph.animations.push(fade)
    // The handler rather than the `finished` promise: settling cancels this
    // animation, and a cancelled animation rejects its promise.
    fade.onfinish = () => {
      if (flight === activeFlight) settle()
    }
  }

  /**
   * Require close geometry and several stable frames because the host can keep
   * moving the row. Near-arrival and post-animation ceilings prevent indefinite
   * hiding; land() snaps before fading.
   */
  const arrived = (value, geometryChanged) => {
    const row = value.hidden
    const bubble = value.bubble
    if (row === null || bubble === null) return false
    const shell = value.morph.shell
    if (shell === null) return false
    // Reuse the read-phase boxes whenever compact()/followTarget() did not
    // change the stand-in's geometry this frame; otherwise read them here only
    // for the frame that actually moved it, never every tick.
    const measured = value.measure
    const reuse = geometryChanged !== true && measured !== null && measured.shell !== null
      && measured.rect !== null && measured.bubble === bubble
    const here = reuse ? measured.shell : shell.getBoundingClientRect()
    const there = reuse ? measured.rect : bubble.getBoundingClientRect()
    // A row with no box yet is not somewhere to land: hold, as land() does.
    if (there.width === 0) return false
    const gap = Math.max(Math.abs(here.top - there.top), Math.abs(here.left - there.left), Math.abs(here.height - there.height))
    // The host's follow pins the tail on every growth while a turn streams, so
    // the row rides up the screen each frame without moving in the transcript.
    // Judging its stillness by the screen top would reset the stable count every
    // frame and hold the flight open for the whole ceiling. Read the row's own
    // place in layout space instead: the scroll offset is added back, in the
    // page's own pixels, so only a real move or rewrap breaks the stillness.
    const scroller = value.scroller !== null && value.scroller.isConnected
      ? value.scroller
      : (value.scroller = row.closest(DOM.CONVERSATION_SCROLL))
    const scrollTop = reuse ? measured.scrollTop : (scroller === null ? 0 : scroller.scrollTop)
    const layoutTop = inPagePixels(there.top) + scrollTop
    const held = value.rowTop !== null
      && Math.abs(layoutTop - value.rowTop) < CHAT_ARRIVED_PX
      && Math.abs(there.height - value.rowHeight) < CHAT_ARRIVED_PX
    value.rowTop = layoutTop
    value.rowHeight = there.height
    if (gap >= CHAT_ARRIVED_NEAR_PX) {
      value.nearAt = null
      value.stable = 0
    } else {
      if (gap < CHAT_ARRIVED_PX && held) {
        value.stable += 1
        if (value.stable >= CHAT_ARRIVED_FRAMES) return true
      } else {
        value.stable = 0
      }
      const now = performance.now()
      if (value.nearAt === null) value.nearAt = now
      if (now - value.nearAt >= CHAT_ARRIVED_CEILING_MS) return true
    }
    const ended = value.endedAt
    return ended !== null && performance.now() - ended >= CHAT_ARRIVED_CEILING_MS
  }

  /**
   * One task a frame: the read phase takes the frame's reading, the write phase
   * places the stand-in from it. A fresh task each time, as a task object cannot
   * be requested while the previous one is still queued — a second send while a
   * flight is in the air would then lose its loop and leave the stand-in behind.
   */
  const requestFlightFrame = () => {
    if (cancelFlightFrame !== null) cancelFlightFrame()
    cancelFlightFrame = requestFrame({
      read() {
        const activeFlight = flight
        if (activeFlight !== null) activeFlight.measure = measureFlight(activeFlight)
      },
      write() {
        cancelFlightFrame = null
        tick()
      },
    })
  }

  /**
   * Per frame only normalize and follow the destination; row replacement stays in
   * the observer. Displacement and shape remain shared compositor keyframe runs,
   * so main-thread stalls cannot separate them.
   */
  const tick = () => {
    const activeFlight = flight
    if (activeFlight === null) return
    if (flightSessionStale(activeFlight)) { settle(); return }
    // Every read this frame needed was taken in the read phase, before any motion
    // wrote: reading here would force a style recalculation each frame.
    const u = activeFlight.morph.progress()
    const compacted = activeFlight.morph.compact(u)
    if (activeFlight.endedAt === null && u >= 1) activeFlight.endedAt = performance.now()
    if (!activeFlight.landing) {
      const moved = followTarget(activeFlight)
      if (u >= 1 && arrived(activeFlight, compacted || moved)) land()
    } else {
      // Through the fade the stand-in is pinned to the row: read and write in the
      // same task, so no frame of lag. A stand-in left a few pixels short uncovers
      // the row's own foot, which reads as a line under the message.
      followTarget(activeFlight, true)
    }
    if (flight === activeFlight) requestFlightFrame()
  }

  /** Start one flight: stand-in up, real row hidden. All of it synchronously — a frame later the reader sees the real bubble flash. */
  const startFlight = (echo, draft) => {
    // A flight still going is settled first: otherwise the old stand-in stays on
    // the page for ever and the old real row keeps its hide mark.
    settle()
    const bubble = userBubble(echo)
    if (bubble === null) return
    // Both ends of the flight, and the window they have to share, in the page's
    // own pixels: that is the space the stand-in's styles are read in.
    const box = inPageBox(bubble.getBoundingClientRect())
    const card = draft.snapshot.box
    const viewport = pageViewport()
    const onSameScreen = sameScreen(card.left, box.left, viewport.width)
      && sameScreen(card.top, box.top, viewport.height)
    if (!onSameScreen) return
    // A message the fold holds flies as the folded message it will stand as.
    const morph = startMorph(draft.snapshot, bubble, box, bubble.hasAttribute(FOLD_ATTR))
    if (morph === null) return
    ghosts.add(morph.wrapper)
    hideRow(echo)
    flight = {
      morph,
      sessionId: conversationSessionId(),
      column: conversationColumn(),
      targetAt: { left: box.left, top: box.top },
      shiftedX: 0,
      shiftedY: 0,
      previous: lastUserRow(),
      hidden: echo,
      landing: false,
      waiting: false,
      stable: 0,
      rowTop: null,
      rowHeight: 0,
      nearAt: null,
      endedAt: null,
      landedRow: null,
      bubble,
      scroller: echo.closest(DOM.CONVERSATION_SCROLL),
      measure: null,
    }
    if (stopRowWatch === null) stopRowWatch = subscribeMutations(document.body, { childList: true, subtree: true, skipQuiet: true }, onRowRecords)
    rescue = window.setTimeout(settle, CHAT_FLIGHT_MS + CHAT_LANDING_MS + CHAT_RESCUE_MARGIN_MS)
    requestFlightFrame()
  }

  /**
   * Wait for this submission's echo. Only hung up once an origin has been
   * captured, so there are no callbacks the rest of the time.
   */
  const dropOrigin = () => {
    origin = null
    if (originTimer !== 0) { window.clearTimeout(originTimer); originTimer = 0 }
    unwatchEcho()
  }

  const normDraftText = (value) => String(value ?? '').replace(/\s+/g, ' ').trim()

  const onEchoRecords = () => {
    const draft = origin
    if (draft === null) {
      dropOrigin()
      return
    }
    const currentSession = conversationSessionId()
    if (performance.now() - draft.capturedAt > CHAT_ORIGIN_TTL_MS
      || (draft.sessionId !== null && currentSession !== null && currentSession !== draft.sessionId)) {
      dropOrigin()
      return
    }
    const wanted = normDraftText(draft.text)
    const echo = takeFreshEcho(handled, wanted === '' ? undefined : (candidate) => {
      const t = normDraftText(candidate.textContent)
      return t === wanted || (t !== '' && wanted.includes(t)) || (t !== '' && t.includes(wanted))
    })
    // Not this origin's echo: leave origin alive until its TTL timer or its own echo arrives.
    if (echo === null) return
    dropOrigin()
    startFlight(echo, draft)
  }

  /** Capture an origin once, from the composer the press belongs to. Not capturing it counts as "this was not a submission", and doing nothing is always safe. */
  const captureOrigin = (target) => {
    // The reader's animation choice is resolved and read here rather than once at
    // install: a still page is a decision the reader can change without a reload.
    if (motionReduced()) return
    // Growing into place needs no origin: the echo alone says a message was sent,
    // and snapshotting the card would only cost a clone.
    if (readPrefs().messageEnter === ENTER_MODES.GROW) return
    const card = target.closest(DOM.COMPOSER_CARD)
    if (!(card instanceof HTMLElement)) return
    const input = findComposerInput(card)
    if (input === null) return
    const draftText = (input.textContent ?? '').trim()
    // An empty draft submits no message, and measuring it would only waste a clone.
    if (draftText === '') return
    const snapshot = snapshotComposer(input, card)
    if (snapshot === null) return
    dropOrigin()
    origin = { capturedAt: performance.now(), sessionId: conversationSessionId(), text: draftText, snapshot }
    // Expire on a timer too, not only on a later mutation: on an idle page no
    // mutation ever arrives, so a draft-less snapshot and its body observer
    // would otherwise stay alive indefinitely.
    originTimer = window.setTimeout(() => {
      originTimer = 0
      if (origin !== null && performance.now() - origin.capturedAt >= CHAT_ORIGIN_TTL_MS - 50) dropOrigin()
    }, CHAT_ORIGIN_TTL_MS)
    if (stopEchoWatch === null) stopEchoWatch = subscribeMutations(document.body, { childList: true, subtree: true, skipQuiet: true }, onEchoRecords)
  }

  /**
   * The two manual submission paths: Enter, and pressing the composer's primary
   * send button. Both run before React clears the draft, so the origin can be
   * measured. Clicking model, attachment, permission or voice controls never
   * snapshots the composer at all.
   */
  const onKeyDown = (event) => {
    if (event.key !== 'Enter' || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return
    if (event.isComposing || !(event.target instanceof Element)) return
    // Enter outside a composer (menus, search, a dialog) submits nothing here.
    const input = event.target.closest(DOM.COMPOSER_INPUT)
    if (input === null) return
    // 0.4.1-alpha.2: plain Enter in an expanded composer inserts a newline; only the Send button submits there.
    const card = input.closest(DOM.COMPOSER_CARD)
    if (card !== null && card.hasAttribute('data-composer-expanded')) return
    captureOrigin(input)
  }

  const onClick = (event) => {
    if (!(event.target instanceof Element)) return
    const button = event.target.closest('button[class*="_primary"]')
    if (button === null || button.closest(DOM.COMPOSER_CARD) === null) return
    if (button.hasAttribute('disabled') || button.disabled === true) return
    // rc.1 gives the separate stop button the same `_primary` class as send. Its square
    // glyph is the structural tell (the skin keys on the same one); a stop press never
    // submits the draft, so it must not clone the composer.
    if (button.querySelector(':scope > svg > rect') !== null) return
    captureOrigin(button)
  }

  document.addEventListener('keydown', onKeyDown, true)
  document.addEventListener('click', onClick, true)
  // The other answer to the same question: the message grows where it lands
  // instead of flying, and that path needs no origin snapshot at all. Both run;
  // whichever the reader picked does the work.
  const grow = watchGrowEnter()

  // The vendored follow reads `ui.chatSend`; the old `isEntering` name never
  // reached it, so it always fell back to the scroll owner's echo watch.
  ui.chatSend = { isEntering: () => flight !== null || grow.entering() }

  return () => {
    delete ui.chatSend
    document.removeEventListener('keydown', onKeyDown, true)
    document.removeEventListener('click', onClick, true)
    grow.stop()
    dropOrigin()
    unwatchRows()
    settle()
  }
}

/**
 * The growing entrance: mark only the row replacing a freshly observed echo, so
 * a restored session's rows never animate. The mark is a decoration and may not
 * outlive the message it is on, so a timer removes it when no animationend
 * arrives — including a reduced-motion change.
 */
function watchGrowEnter() {
  const handled = new WeakSet()
  const column = conversationColumn()
  if (column !== null) {
    for (const echo of column.querySelectorAll(DOM.SUBMISSION_ECHO)) handled.add(echo)
  }
  let hidden = null
  let marked = null
  let onAnimationEnd = null
  let previous = null
  let rescue = 0
  let growRescue = 0
  let stopRowWatch = null
  let stopEchoWatch = null

  const unmark = () => {
    window.clearTimeout(growRescue)
    growRescue = 0
    if (marked !== null) {
      if (onAnimationEnd !== null) marked.removeEventListener('animationend', onAnimationEnd)
      marked.removeAttribute(ENTER_ATTR)
    }
    marked = null
    onAnimationEnd = null
  }
  const unwind = () => {
    if (stopRowWatch !== null) stopRowWatch()
    stopRowWatch = null
    window.clearTimeout(rescue)
    rescue = 0
    unmark()
    if (hidden !== null) hidden.removeAttribute(FLYING_ATTR)
    hidden = null
    previous = null
  }

  const growRow = (records) => {
    if (!touchesUserRow(records)) return
    const row = currentRow(previous)
    if (row === null) return
    unwind()
    marked = row
    row.setAttribute(ENTER_ATTR, '')
    // Removed explicitly in unmark(), not { once: true }: a child's animationend
    // bubbles here and would consume a once listener without unmarking the row.
    onAnimationEnd = (event) => { if (event.target === marked) unmark() }
    row.addEventListener('animationend', onAnimationEnd)
    growRescue = window.setTimeout(unmark, motionMs('--dsh-claude-duration-enter') * 4)
  }

  const onEchoRecords = () => {
    if (hidden !== null) return
    if (readPrefs().messageEnter !== ENTER_MODES.GROW) return
    // The reader's animation choice is read here rather than once at install: a
    // still page writes the message without the growth.
    if (motionReduced()) return
    const echo = takeFreshEcho(handled)
    if (echo === null) return
    previous = lastUserRow()
    hidden = echo
    echo.setAttribute(FLYING_ATTR, '')
    if (stopRowWatch === null) stopRowWatch = subscribeMutations(document.body, { childList: true, subtree: true, skipQuiet: true }, growRow)
    rescue = window.setTimeout(unwind, motionMs('--dsh-claude-duration-enter') * 4)
  }

  // The fly entrance is the default and needs no echo watcher at all. Only
  // subscribe while grow is the selected, animated entrance; switching back
  // releases the subscription and any pending grow marks at once.
  const syncEchoWatch = () => {
    const wanted = readPrefs().messageEnter === ENTER_MODES.GROW && !motionReduced()
    if (wanted) {
      if (stopEchoWatch === null) {
        stopEchoWatch = subscribeMutations(document.body, { childList: true, subtree: true, skipQuiet: true }, onEchoRecords)
      }
      return
    }
    if (stopEchoWatch !== null) {
      stopEchoWatch()
      stopEchoWatch = null
    }
    unwind()
  }
  syncEchoWatch()
  const stopPrefs = subscribePrefs(syncEchoWatch)
  const stop = () => {
    stopPrefs()
    if (stopEchoWatch !== null) {
      stopEchoWatch()
      stopEchoWatch = null
    }
    unwind()
  }
  /** Whether the reader's message is taking its place: the echo waiting, or the row growing where it landed. */
  const entering = () => hidden !== null || marked !== null
  return { stop, entering }
}
