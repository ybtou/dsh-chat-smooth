/**
 * The reveal's frame loop and the engine that owns it.
 *
 * A character is drawn the moment it arrives, at the faintest step, by a
 * synchronous paint right after the scan. A scheduled frame would leave one
 * frame of full-strength text, which the eye reads as a flash.
 */
function createRevealHighlights(registry, HighlightConstructor) {
  /** One highlight per step: registered once, its segments swapped every frame. */
  const highlights = new Array(CHAT_REVEAL_STEPS).fill(null)
  /** The characters still waiting for their turn: drawn in no colour at all. */
  let pending = null

  const clearHighlights = () => {
    for (let step = 0; step < CHAT_REVEAL_STEPS; step += 1) {
      if (highlights[step] === null) continue
      registry.delete(REVEAL_HIGHLIGHT_PREFIX + step)
      highlights[step] = null
    }
    if (pending !== null) {
      registry.delete(REVEAL_PENDING_HIGHLIGHT)
      pending = null
    }
  }

  /**
   * Keep every step's highlight after every other plugin's.
   *
   * Where two highlights cover the same text and both set `color`, the one
   * registered later wins — measured in Chromium, a second highlight's `color`
   * replaces the first one's outright. An inline-code renderer that colours its
   * spans through its own highlights therefore erases this fade from every span
   * it owns, and it registers its highlights when it starts while these are
   * registered the first time a step is used, so which comes last is a matter of
   * when each plugin happened to run.
   *
   * One pass over the registry answers it: if the last highlight that is not
   * this engine's own sits after all of this engine's, they are moved to the end
   * — deleting and setting a highlight again puts it last, which was measured to
   * change who paints. A page with no rival highlights never moves anything, and
   * a page where the rivals already came first pays one pass and nothing else.
   */
  const keepLast = () => {
    let at = 0
    let lastForeign = -1
    let lastOwn = -1
    for (const key of registry.keys()) {
      if (key.startsWith(REVEAL_HIGHLIGHT_PREFIX)) lastOwn = at
      else lastForeign = at
      at += 1
    }
    if (lastForeign < 0 || lastOwn > lastForeign) return
    for (let step = 0; step < CHAT_REVEAL_STEPS; step += 1) {
      const highlight = highlights[step]
      if (highlight === null) continue
      const name = REVEAL_HIGHLIGHT_PREFIX + step
      registry.delete(name)
      registry.set(name, highlight)
    }
    if (pending !== null) {
      registry.delete(REVEAL_PENDING_HIGHLIGHT)
      registry.set(REVEAL_PENDING_HIGHLIGHT, pending)
    }
  }

  /**
   * Swap this step's segments for this batch. The registry is written once per
   * step, the first time it is used; unregistering and registering every step on
   * each frame would make the browser rebuild its highlight markers each time.
   */
  const showStep = (step, ranges) => {
    let highlight = highlights[step]
    if (ranges.length === 0) {
      if (highlight !== null && highlight.size > 0) highlight.clear()
      return
    }
    if (highlight === null) {
      highlight = new HighlightConstructor()
      highlights[step] = highlight
      registry.set(REVEAL_HIGHLIGHT_PREFIX + step, highlight)
    } else {
      highlight.clear()
    }
    for (const range of ranges) highlight.add(range)
  }

  /** The same swap for the characters whose turn has not come. */
  const showPending = (ranges) => {
    if (ranges.length === 0) {
      if (pending !== null && pending.size > 0) pending.clear()
      return
    }
    if (pending === null) {
      pending = new HighlightConstructor()
      registry.set(REVEAL_PENDING_HIGHLIGHT, pending)
    } else {
      pending.clear()
    }
    for (const range of ranges) pending.add(range)
  }

  /**
   * Add ranges to the pending highlight without clearing it.
   *
   * For the covering a scan draws before the browser paints: the characters queued
   * before are already covered by what the last frame drew, and only the new ones
   * need a range. Rebuilding the whole queue there cost a registration per queued
   * character on every scan — measured at 370 a frame for a queue that is one range.
   * The caller makes sure the highlight exists and holds the queue as it stood.
   */
  const extendPending = (ranges) => {
    for (const range of ranges) pending.add(range)
  }

  return { clearHighlights, showStep, showPending, extendPending, keepLast }
}

/**
 * Publish elements' own colours to the fade's variable.
 *
 * What matters is the colour the markdown layer actually paints — a link's
 * token, a syntax token, a list marker — not what this module last wrote. The
 * computed colour is read once per element and read again only when what decides
 * it changes: the element's own class and the page's light or dark theme.
 *
 * The work is done in three passes over the whole batch, never interleaved. A read
 * that follows a write forces the style to be recalculated before the read can
 * answer, so a loop that marks an element, reads its colour, writes, and moves to
 * the next pays a recalculation per element — and a syntax-highlighted block is
 * hundreds of spans. Measured over 840 token spans: 5.27ms interleaved, 1.38ms when
 * every read comes before every write.
 *
 * The colours are written as generated rules keyed by a data attribute rather than
 * as an inline style per element, so a block with five colours among hundreds of
 * spans adds five rules and no inline styles at all.
 */
function createRunColorPublisher() {
  const readUnder = new WeakMap()
  const keysByColor = new Map()
  let sheet = null
  let writtenRules = ''

  const rewriteRules = () => {
    const rules = []
    for (const [color, key] of keysByColor) {
      rules.push('[' + REVEAL_RUN_ATTR + '][' + REVEAL_COLOR_KEY_ATTR + '="' + key + '"] { ' + REVEAL_COLOR_VAR + ': ' + color + ' }')
    }
    const next = rules.join('\n')
    if (next === writtenRules) return
    writtenRules = next
    if (sheet === null) {
      sheet = document.createElement('style')
      sheet.setAttribute('data-dsh-motion-reveal-colors', '')
      document.head.appendChild(sheet)
    }
    sheet.textContent = next
  }

  /**
   * @param elements - every element the batch is about to fade.
   */
  return (elements) => {
    // Pass one: which elements need a decision at all. Nothing is written here.
    const decidedBy = (document.body.hasAttribute(DOM.DARK) ? 'dark ' : 'light ')
    const pending = []
    const seen = new Set()
    for (const element of elements) {
      if (element === null || !element.isConnected) continue
      if (seen.has(element)) continue
      seen.add(element)
      const key = decidedBy + (element.getAttribute('class') ?? '')
      if (readUnder.get(element) === key) continue
      pending.push([element, key])
    }
    if (pending.length === 0) return
    // Pass two: every read, with nothing written in between, so the style is
    // calculated once for the whole batch instead of once per element.
    const colors = pending.map(([element]) => getComputedStyle(element).color)
    // Pass three: every write.
    for (const [at, [element, key]] of pending.entries()) {
      readUnder.set(element, key)
      if (!element.hasAttribute(REVEAL_RUN_ATTR)) element.setAttribute(REVEAL_RUN_ATTR, '')
      const color = colors[at]
      let slot = keysByColor.get(color)
      if (slot === undefined) {
        slot = 'c' + keysByColor.size
        keysByColor.set(color, slot)
      }
      if (element.getAttribute(REVEAL_COLOR_KEY_ATTR) !== slot) element.setAttribute(REVEAL_COLOR_KEY_ATTR, slot)
    }
    rewriteRules()
  }
}

/** Whether the text of one node between two offsets is all whitespace. */
function blankText(data, from, to) {
  for (let at = from; at < to; at += 1) {
    if (data.charCodeAt(at) > 32) return false
  }
  return true
}

/**
 * Whether the text between two offsets of a container's index is all whitespace.
 *
 * @param entries - the container's text index, in document order.
 * @param from - the offset the earlier segment ends at.
 * @param to - the offset the later one starts at.
 */
function blankBetween(entries, from, to) {
  if (to < from) return false
  for (let index = revealEntryAt(entries, from); index < entries.length; index += 1) {
    const entry = entries[index]
    if (entry === undefined || entry.start >= to) break
    const begin = Math.max(from, entry.start)
    const end = Math.min(to, entry.start + entry.data.length)
    for (let at = begin - entry.start; at < end - entry.start; at += 1) {
      if (entry.data.charCodeAt(at) > 32) return false
    }
  }
  return true
}

/** The frame loop, with the engine's timestamps in `state`. */
function createRevealPainter(state, hooks) {
  const { clearHighlights, publishRunColor, showStep, showPending, extendPending, keepLast } = hooks

  const scheduleFrame = () => {
    // Only ever one frame queued: a second would repaint the same steps in the
    // same frame, and the two writes would fight over which step each character
    // is drawn in.
    if (state.cancelPaintFrame !== null) {
      state.cancelPaintFrame()
      state.cancelPaintFrame = null
    }
    state.cancelPaintFrame = requestFrame({
      write(now) {
        paint(now)
      },
    })
  }

  /**
   * Cover the characters a scan just queued, before the browser paints its batch.
   *
   * This is the one thing that cannot wait for a frame: a character the scan queued
   * but has not yet covered is drawn in its own colour, so the reader would see it
   * solid for one frame and then go transparent — the flash.
   *
   * Only the new characters get a range, added to what the pending highlight already
   * holds. The characters queued before are covered by the last frame's pending
   * highlight, which is still on the screen; the queue is in document order, so the
   * new ones come after everything it covers.
   *
   * Rebuilding the whole queue here was the cost of every frame of a stream. A scan
   * runs on every batch, several times a frame while the host writes quickly, and a
   * rebuild is a registration per queued character each time — measured at 370 a
   * frame for a queue that is one range when the frame draws it.
   *
   * When the highlight is not holding the queue — it has not been drawn yet, or the
   * last frame found the queue empty and cleared it — it is built from the whole
   * queue, once. `state.pendingCovered` is how many runs of the queue the highlight
   * was last drawn with.
   *
   * @param created - the runs this scan queued, in document order.
   */
  const cover = (created) => {
    const toRange = (segment) => new StaticRange({
      startContainer: segment.node,
      startOffset: segment.start,
      endContainer: segment.node,
      endOffset: segment.end,
    })
    const merge = (runs) => {
      const ranges = []
      let previous = null
      for (const run of runs) {
        // Same node, and nothing but whitespace between: the queue leaves whitespace
        // out, so neighbouring characters are never strictly adjacent, and a merge
        // that insisted on it left a block one range per token. No glyph is drawn
        // for whitespace, so covering it shows nothing.
        if (previous !== null && previous.node === run.node && previous.end <= run.nodeStart
          && blankText(run.node.data, previous.end, run.nodeStart)) {
          previous.end = run.nodeEnd
          continue
        }
        previous = { node: run.node, start: run.nodeStart, end: run.nodeEnd }
        ranges.push(previous)
      }
      return ranges
    }
    const queue = state.pendingRuns
    if (state.pendingCovered === queue.length - created.length && state.pendingCovered > 0) {
      extendPending(merge(created).map(toRange))
    } else {
      showPending(merge(queue).map(toRange))
    }
    state.pendingCovered = queue.length
    // The frame that follows takes the characters off the queue, and it earns them
    // against the last frame that drew. An engine that has been idle has drawn none,
    // and a frame that measures no interval takes nothing at all: the first frame
    // after an opening batch was spent whole, with the batch sitting covered. The
    // interval is backdated to one frame, so that frame earns a full frame's worth.
    if (state.lastFrameAt === 0) state.lastFrameAt = performance.now() - CHAT_REVEAL_BURST_FRAME_MS
    // The frame will redraw the pending highlight by looking the runs up in the text
    // index and compare it against what it last drew. What is on the screen now was
    // made another way, so the record is emptied: an empty record never compares
    // equal to a non-empty list, so the frame redraws it exactly once.
    state.paintedStepRuns[CHAT_REVEAL_STEPS] = []
    // And it has to run: nothing else takes these characters off the queue. A frame
    // already queued is left alone — `scheduleFrame` would cancel it and request
    // another, and with a batch arriving every frame that is a frame cancelled every
    // time, so the loop never ran and nothing was ever revealed (measured: zero
    // frame callbacks over a hundred and twenty).
    if (state.cancelPaintFrame === null) scheduleFrame()
  }

  /**
   * Draw a frame.
   *
   * @param now - the timestamp to measure this frame against.
   * @param redrawOnly - the state was cleared under the engine — a conversation
   *   switch — and what is on the screen no longer matches it. That call happens
   *   between two animation frames and must not count as a frame of its own: doing
   *   so reset the interval the next real frame measured, and the reveal then earned
   *   a few milliseconds' worth per frame however deep the queue was — measured at
   *   1.3 characters a frame with a queue of six hundred.
   */
  const paint = (now, redrawOnly = false) => {
    // The handle is cleared either way: it names the frame this call is running in, and
    // leaving it set while scheduling the next one made `scheduleFrame` cancel a task
    // that had already run — which `requestFrame` rejects as already requested, and the
    // rejection was swallowed, so the loop stopped for good and the queue never drained.
    state.cancelPaintFrame = null
    // The fade runs on a clock of its own, advanced by one bounded slice a frame.
    // A long task, a GC pause or a heavy paint hands the wall clock a couple of
    // hundred milliseconds; spending that here would age every queued character
    // at once, which is the catch-up lurch a reader sees as the answer being
    // dumped. The stall is repaid over the frames that follow instead.
    //
    // It advances even with nothing queued, because a fold's quiet deadline is
    // written on it and has to come round while an answer is still arriving and
    // nothing of it is being painted. A page that was hidden simply does not
    // advance it: the clock is a budget of drawn time, and a stretch nobody
    // watched is not part of it.
    //
    // A slow frame costs this engine nothing it can spare. Its own work is a
    // handful of highlight ranges — measured at one to four milliseconds for ten
    // thousand of them — so a machine that is behind is behind for reasons of its
    // own, and standing the fade down for it only turns a busy patch into an
    // answer that appears in one piece.
    const previousFrameAt = state.lastFrameAt
    // A redraw measures nothing and advances nothing: it paints what the scan just
    // queued, so the reader never sees a frame of full-strength text, and it is not a
    // frame of the fade. It must leave the frame clock exactly as it found it — the
    // real frame that follows measures its interval from `lastFrameAt`, and a redraw
    // that stamped its own timestamp there made every real frame measure zero, so the
    // reveal never consumed anything at all.
    const gap = redrawOnly ? 0 : (previousFrameAt === 0 ? 0 : now - previousFrameAt)
    if (!redrawOnly) state.lastFrameAt = now
    // A frame the page is slow enough to produce is followed as it is, so the
    // fade keeps its wall-clock length when the host is busy; a single hitch is
    // still repaid over the frames that follow instead of in one jump.
    const slice = gap >= CHAT_REVEAL_SLOW_FRAME_MS ? gap : Math.min(gap, CHAT_REVEAL_MAX_FRAME_STEP_MS)
    if (gap > 0 && gap < CHAT_REVEAL_HIDDEN_GAP_MS) state.clock += slice
    // Take this frame's characters off the head of the queue.
    //
    // The rate is the reference stream renderer's pressure curve: what is waiting
    // sets the pace, so a few characters arriving at a time are drawn at a
    // reader's speed and a burst is worked off faster — but always from the head,
    // so what appears next is always the next thing in the text. The fractional
    // remainder is carried in `queueDebt`, which is what makes a rate below one
    // character a frame still advance smoothly instead of rounding to nothing.
    //
    // The backlog is counted in characters: the rates below are characters a second,
    // and a run is a stretch of characters inside one text node, not one character.
    let backlog = 0
    /** What this frame took off the queue, so the count below needs no second walk. */
    let drainedChars = 0
    for (const run of state.pendingRuns) backlog += run.length
    if (backlog > 0 && gap > 0) {
      // The pace is the arrival's, not a curve's. `base` is how fast the answer is
      // actually being written — the faster of two moving averages of what has
      // arrived — so a slow answer is drawn slowly and a fast one quickly. On top of
      // it, a queue past the live lag ceiling is closed within CATCHUP_SECONDS, which
      // is what keeps the reveal from falling behind a burst.
      const baseCps = Math.max(
        CHAT_REVEAL_MIN_CPS,
        Math.min(CHAT_REVEAL_MAX_FLUSH_CPS, Math.max(state.emaCps, state.arrivalCpsEma)),
      )
      const idleMs = state.lastArrivalAt === 0 ? Number.POSITIVE_INFINITY : performance.now() - state.lastArrivalAt
      const writing = idleMs <= CHAT_REVEAL_ACTIVE_WINDOW_MS
      // The rate the answer is being written at, and no faster: a reader's pace for
      // an answer that is arriving a few characters at a time. Once nothing has
      // arrived for a moment the tail drains a little faster than it was written, so
      // the end of an answer does not drag.
      const written = writing
        ? Math.min(CHAT_REVEAL_MAX_FLUSH_CPS, baseCps * 1.08)
        : Math.max(CHAT_REVEAL_IDLE_CPS, Math.min(CHAT_REVEAL_MAX_FLUSH_CPS, baseCps * CHAT_REVEAL_IDLE_MULTIPLE))
      // How much is queued past the lag the reveal is allowed to sit behind, and the
      // rate that closes it within CATCHUP_SECONDS.
      //
      // This is added on top of the written pace and is not held to the same
      // ceiling. Clamping the sum to MAX_FLUSH_CPS left the catch-up term with
      // nothing to add: the written pace alone filled the ceiling, so a queue of a
      // few hundred characters drained at the written pace — measured at three
      // hundred characters a second, the last 480 of a block taking a second and a
      // half. What is queued past the lag is behind, not being written, and the
      // reader is waiting for it.
      const overflow = Math.max(0, backlog - CHAT_REVEAL_LIVE_LAG_CHARS)
      const catchup = overflow > 0 ? overflow / CHAT_REVEAL_CATCHUP_SECONDS : 0
      const speedCps = Math.max(CHAT_REVEAL_MIN_CPS, written + catchup)
      // A block is mounted whole, not written: a code fence or a table puts a few
      // thousand characters into the queue in one batch, and fading them at a
      // reader's pace leaves the queue deep for seconds after the block is finished —
      // measured at 2690 characters for a 120-line block, still 1374 after a second
      // and a half, never catching up while the prose after it kept arriving.
      //
      // So a queue past the burst mark is cleared in BURST_SECONDS rather than at a
      // rate. What the reader sees is the block arriving quickly and then the prose
      // resuming at its own pace, which is how the block itself was delivered.
      let burstPerFrame = 0
      if (backlog > CHAT_REVEAL_BURST_BACKLOG) {
        // Clearing the backlog in BURST_SECONDS. The count is what this frame's own
        // length is worth at that rate, so the queue empties in the same wall-clock
        // time whatever the refresh rate is, and a slow frame does not hand the
        // reader half the block: the frame's length is capped first. A count per
        // frame divided by sixty was the same rate read as if every display drew
        // sixty frames — measured at 300 Hz, it cleared a 1400-character queue at
        // a third of the intended pace and the block after it never drained.
        const frameMs = Math.min(gap, CHAT_REVEAL_MAX_FRAME_STEP_MS)
        burstPerFrame = Math.min((CHAT_REVEAL_BURST_PER_FRAME * frameMs) / CHAT_REVEAL_BURST_FRAME_MS, (backlog * frameMs) / (CHAT_REVEAL_BURST_SECONDS * 1000))
      }
      // The interval is the fade's own, not the wall clock's. A frame that took a
      // hundred milliseconds — a markdown re-render, a tool's output landing, the
      // host's own stall — would otherwise earn a hundred milliseconds of reveal at
      // once and hand the reader several lines in one frame: the answer appears to
      // arrive faster than it fades, which is exactly what a slow frame looks like.
      // The fade is a budget of drawn time, so the hitch is repaid over the frames
      // that follow, at the same pace as always.
      const earned = Math.max(0, state.queueDebt) + (speedCps * Math.min(gap, CHAT_REVEAL_MAX_FRAME_STEP_MS)) / 1000
      // At least one character a frame while anything is queued: a pace under a
      // character a frame would otherwise sit on a fractional remainder and the fade
      // would stall, which reads as the answer freezing rather than being drawn.
      const fromRate = Math.max(1, Math.floor(earned))
      // A burst takes its count off the queue on top of what the rate earned.
      let revealChars = Math.min(backlog, burstPerFrame > 0 ? Math.max(fromRate, Math.floor(burstPerFrame)) : fromRate)
      // While the answer is being written, one frame does not start more than a
      // frame's worth: the frame is the instant the reader sees by, so characters
      // taken together fade together. A late frame has earned more, and spending it
      // here is a block of text lighting at once — measured, twenty-five neighbours
      // in one step. What is earned and not spent is carried to the frames that
      // follow. A burst is not capped: its characters were never written one at a
      // time, so there is no arrival order for the reader to follow.
      if (burstPerFrame === 0) {
        const perFrame = Math.ceil((speedCps * CHAT_REVEAL_BURST_FRAME_MS) / 1000)
        const cap = Math.min(CHAT_REVEAL_START_CAP_MAX, Math.max(CHAT_REVEAL_START_CAP_MIN, perFrame))
        if (revealChars > cap) revealChars = cap
      }
      // That cap is a reader's pace for an answer that is keeping up, and only for
      // one. A paragraph that arrives in a single opening batch is covered whole and
      // then drawn four a frame — measured, two hundred characters against a model
      // writing three a frame closed the backlog by one a frame, so the reveal sat
      // three seconds behind and every character after it was drawn into a queue.
      //
      // Past the lag the pace follows the backlog instead: the reader's pace, plus one
      // more a frame for every CATCHUP_PER_FRAME characters behind. It is added
      // rather than substituted for, because the model keeps writing into the queue
      // while it is being closed — a catch-up of a fixed count drew five against three
      // arriving and closed two a frame, measured. A line or so ahead draws a few more
      // than arrived, a paragraph ahead a dozen; the stamp below keeps even those one
      // step of the fade apart, so the front still travels character by character. A
      // mounted block goes by the burst rule above, not this one.
      const catchingUp = burstPerFrame === 0 && backlog > CHAT_REVEAL_LIVE_LAG_CHARS
      if (catchingUp) {
        const behind = backlog - CHAT_REVEAL_LIVE_LAG_CHARS
        const base = Math.min(CHAT_REVEAL_START_CAP_MAX, Math.max(CHAT_REVEAL_START_CAP_MIN, Math.ceil((written * CHAT_REVEAL_BURST_FRAME_MS) / 1000)))
        const catchupCap = Math.min(
          CHAT_REVEAL_CATCHUP_CAP_MAX,
          Math.max(CHAT_REVEAL_CATCHUP_CAP_MIN, base + Math.ceil(behind / CHAT_REVEAL_CATCHUP_PER_FRAME)),
        )
        if (revealChars < catchupCap) revealChars = Math.min(backlog, catchupCap)
      }
      // What a frame earns and does not spend is carried — but only a frame's worth.
      // The debt is the fraction that keeps a sub-character rate moving, not a credit
      // later frames are repaid from: unbounded it grew by twenty a frame while the
      // cap held (measured at 314 with the queue barely moved), and a debt that large
      // makes every later frame earn several times its cap.
      const frameEarned = (speedCps * CHAT_REVEAL_BURST_FRAME_MS) / 1000
      state.queueDebt = revealChars >= backlog ? 0 : Math.min(frameEarned, Math.max(0, earned - revealChars))
      if (revealChars > 0) {
        // Runs are taken whole, never split. A run is one character — two code units for
        // a surrogate pair — so a budget in characters is met by taking runs until the
        // next one would overrun it. Splitting a run was what made a paragraph arrive in
        // pieces: its head started fading while its rest waited in the same text node.
        //
        // THE FADE IS PER CHARACTER: each character starts after the one before it and
        // never with it. What keeps it so is HOW MANY one frame takes while the answer
        // is being written — the frame is the instant the reader sees by — and that is
        // decided above, by the rate: a frame takes about what arrived in a frame, so
        // one frame's characters and the next frame's are a step of the fade apart.
        //
        // A catch-up frame takes more than arrived, and those stamped alike would all
        // draw in one step — one piece, which is what it exists not to be. One step of
        // the fade between them keeps a dozen taken together a dozen in a row.
        // How long each of these characters takes to reach solid.
        //
        // The fade is sixteen steps over its length, so a character rests in each step for
        // `fadeMs / 16`. Two characters stamped closer together than that share a step, and a
        // step is what the eye reads as one instant: a frame's worth of characters stamped
        // alike is a block brightening at once.
        //
        // The fade is divided by what this frame took, which keeps the count in flight — the
        // ranges the page actually pays for, and what decides whether the fade still reads as
        // sequential — the same at every rate. `IN_FLIGHT × FRAME / taken` is the length that
        // holds exactly `IN_FLIGHT` characters mid-fade; the rate ceiling in `70-reveal-scan`
        // is derived from the same two numbers. A frame that takes one character leaves the
        // fade at its full length, which is every frame of an answer written at a readable pace.
        const taken1 = Math.max(1, revealChars)
        const fadeMs = Math.min(
          CHAT_REVEAL_MS,
          Math.max(CHAT_REVEAL_MIN_FADE_MS, (CHAT_REVEAL_MAX_IN_FLIGHT_CHARS * CHAT_REVEAL_BURST_FRAME_MS) / taken1),
        )
        const staggerStep = fadeMs / CHAT_REVEAL_STEPS
        const queue = state.pendingRuns
        let spent = 0
        let taken = 0
        while (taken < queue.length) {
          const run = queue[taken]
          if (spent >= revealChars || (spent > 0 && spent + run.length > revealChars)) break
          run.bornAt = state.clock + spent * staggerStep
          run.fadeMs = fadeMs
          state.liveRuns.push(run)
          spent += run.length
          taken += 1
        }
        queue.splice(0, taken)
        drainedChars = spent
      }
    }
    if (state.liveRuns.length === 0 && state.pendingRuns.length === 0) {
      clearHighlights()
      // Nothing is drawn any more, so the next fade must draw its steps again.
      state.paintedStepRuns = []
      state.pendingCharsCache = 0
      return
    }
    /** The segment each step has already drawn this frame; a following segment that touches it is merged in. */
    const drawn = new Array(CHAT_REVEAL_STEPS + 1).fill(null)
    const buckets = []
    const stepRuns = []
    for (let step = 0; step < CHAT_REVEAL_STEPS; step += 1) {
      buckets.push([])
      stepRuns.push([])
    }
    // One more slot for the characters still waiting: they are drawn in no colour
    // at all, so they are a step of the same shape with a rule of its own.
    const pendingSlot = CHAT_REVEAL_STEPS
    buckets.push([])
    stepRuns.push([])
    /** Live segments are compacted in place: splice would move every later element. */
    let kept = 0
    /** Characters taken off the queue that have not started their fade — see `pendingChars`. */
    let notStarted = 0
    let lastContainer = null
    let lastEntryIndex = 0
    /** Elements whose colour has to be settled this frame, published as one batch. */
    const recolor = []
    for (let index = 0; index < state.liveRuns.length; index += 1) {
      const run = state.liveRuns[index]
      if (run === undefined) continue
      // Age is read on the fade's own clock: a character stamped ahead of it has
      // not started yet. It goes in the waiting slot and is drawn in no colour at
      // all, exactly like one the frame has not reached.
      //
      // It used to wait in the faintest step instead, floored to step zero — and
      // that is what made the top of a fast answer read as a block appearing: a
      // catch-up frame takes a dozen characters, stamps them a step apart, and
      // every one of those dozen was therefore drawn at the same faint alpha in the
      // same frame, then climbed together. Measured on the real page, an opening
      // batch showed its first thirteen characters at once that way.
      const age = state.clock - run.bornAt
      // The length this character was stamped with, not the constant: a frame that took more
      // than one character shortened it, so that its characters finish brightening inside the
      // time the frame's worth of them spans. See the stamp above.
      const fadeMs = run.fadeMs ?? CHAT_REVEAL_MS
      if (age < 0) notStarted += run.length
      // Done: it is as solid as the text around it and needs no highlight.
      if (age >= fadeMs) continue
      state.liveRuns[kept] = run
      kept += 1
      const snapshot = state.textSnapshots.get(run.container)
      if (snapshot === undefined) continue

      const entries = snapshot.entries
      const end = run.start + run.length
      let firstIndex
      if (run.container === lastContainer && lastEntryIndex < entries.length) {
        const cursor = entries[lastEntryIndex]
        if (cursor !== undefined && run.start >= cursor.start) {
          let at = lastEntryIndex
          while (at + 1 < entries.length && entries[at + 1].start <= run.start) at += 1
          firstIndex = at
        } else {
          firstIndex = revealEntryAt(entries, run.start)
        }
      } else {
        firstIndex = revealEntryAt(entries, run.start)
      }
      lastContainer = run.container
      lastEntryIndex = firstIndex
      const firstEntry = entries[firstIndex]
      if (firstEntry === undefined) continue
      if (firstEntry.start >= end) continue
      const start = Math.max(0, run.start - firstEntry.start)
      let lastNode = firstEntry.node
      let lastEnd = Math.min(firstEntry.node.data.length, end - firstEntry.start)
      for (let next = firstIndex + 1; next < entries.length; next += 1) {
        const entry = entries[next]
        if (entry === undefined) break
        if (entry.start >= end) break
        lastNode = entry.node
        lastEnd = Math.min(entry.node.data.length, end - entry.start)
      }
      // The colour is published now, when the character's turn comes, not when it
      // was scanned. A queued character is drawn `transparent` and needs no colour,
      // so publishing one for it at arrival was the whole cost of a code block
      // appearing: hundreds of spans, two attribute writes each, 19ms in that frame.
      // The publisher keeps its own record of what it has decided, so a character
      // already published costs one map lookup here.
      const element = firstEntry.node.parentElement
      if (element !== null) recolor.push(element)

      // A character whose turn has not come is drawn in no colour at all, rather
      // than at the faintest step: the host lays a whole batch out in one frame, and
      // showing all of it faint at once is the paragraph of grey placeholders a
      // reader sees instead of an answer arriving character by character. The same
      // holds for one taken off the queue but stamped ahead of the clock — it has
      // not started either.
      const step = age < 0
        ? pendingSlot
        : Math.min(CHAT_REVEAL_STEPS - 1, Math.floor((age / fadeMs) * CHAT_REVEAL_STEPS))
      const bucket = buckets[step]
      if (bucket === undefined) continue
      // A settled step's characters already carry their own colour, so drawing them for a block
      // the reader cannot see pays for a repaint nobody looks at — measured, that is where most of
      // a long answer's frame goes. The pending slot is never skipped: those characters are
      // invisible until their turn, and dropping their range would show unfaded text the moment
      // it scrolled into view.
      if (step !== pendingSlot && !revealBlockVisible(firstEntry.block)) {
        REVEAL_CLIP_STATS.skipped += 1
        continue
      }
      stepRuns[step].push(run)
      // Two of this step's characters merge into one range when the only text
      // between them is whitespace. Whitespace has no glyph, so covering it draws
      // nothing, and a highlight's cost is its ranges: a code block is one text node
      // while it streams and three thousand once it is coloured, and the characters
      // fading through it went from a handful of ranges to fifteen hundred in the
      // frame it was coloured — measured, 74 ms. The queue leaves whitespace out, so
      // neighbouring characters are never adjacent and a stricter test never merged.
      const previous = drawn[step]
      if (previous !== null && previous.container === run.container && previous.endAt <= run.start
        && blankBetween(entries, previous.endAt, run.start)) {
        previous.endNode = lastNode
        previous.end = lastEnd
        previous.endAt = end
        continue
      }
      const segment = { container: run.container, startNode: firstEntry.node, start, endNode: lastNode, end: lastEnd, endAt: end }
      drawn[step] = segment
      bucket.push(segment)
    }
    state.liveRuns.length = kept
    // One call for the frame: every read before every write.
    if (recolor.length > 0) publishRunColor(recolor)
    // The queue's own characters, drawn in no colour until their turn comes.
    if (state.pendingRuns.length > 0) {
      const waiting = buckets[pendingSlot]
      let lastPendingContainer = null
      let lastPendingIndex = 0
      /** The last queued segment drawn, so adjacent ones merge into one range. */
      let previousWaiting = null
      for (const run of state.pendingRuns) {
        const snapshot = state.textSnapshots.get(run.container)
        if (snapshot === undefined) continue
        const entries = snapshot.entries
        const end = run.start + run.length
        let firstIndex
        if (run.container === lastPendingContainer) {
          let at = lastPendingIndex
          while (at + 1 < entries.length && entries[at + 1].start <= run.start) at += 1
          firstIndex = at
        } else {
          firstIndex = revealEntryAt(entries, run.start)
        }
        lastPendingContainer = run.container
        lastPendingIndex = firstIndex
        const firstEntry = entries[firstIndex]
        if (firstEntry === undefined || firstEntry.start >= end) continue
        const start = Math.max(0, run.start - firstEntry.start)
        let lastNode = firstEntry.node
        let lastEnd = Math.min(firstEntry.node.data.length, end - firstEntry.start)
        for (let next = firstIndex + 1; next < entries.length; next += 1) {
          const entry = entries[next]
          if (entry === undefined || entry.start >= end) break
          lastNode = entry.node
          lastEnd = Math.min(entry.node.data.length, end - entry.start)
        }
        // Every queued character is drawn in the same colour, so a whole run of them
        // is one range, not one range each. Without this merge a thousand waiting
        // characters register a thousand ranges, and that is rebuilt on every frame
        // of the answer: measured at 196 registrations a frame, each one a repaint
        // of the region the reader is trying to read.
        //
        // Only ranges that end in the node the next one starts in can merge: the
        // end offset is counted from the end node, so a range that spans on into
        // another node would have its end written in the wrong node's coordinates,
        // and the highlight would stop covering the text it was meant to hide.
        //
        // The same test as the steps', and for the same reason: the queue is in
        // document order, so the characters of this run follow the last segment's
        // with nothing queued between them, and the only text there can be is
        // whitespace — which no glyph is drawn for.
        if (previousWaiting !== null
          && previousWaiting.container === run.container
          && previousWaiting.endAt <= run.start
          && blankBetween(entries, previousWaiting.endAt, run.start)) {
          previousWaiting.endNode = lastNode
          previousWaiting.end = lastEnd
          previousWaiting.endAt = end
          continue
        }
        const segment = { container: run.container, startNode: firstEntry.node, start, endNode: lastNode, end: lastEnd, endAt: end }
        previousWaiting = segment
        waiting.push(segment)
      }
    }
    // A step's highlight is rewritten only when what it holds has changed. Its
    // characters sit in the same step for a whole step's length — 45 ms at the
    // current fade — so most frames find every list as it was. Writing them again
    // anyway repaints the whole faded region every frame, which is what a reader
    // scrolling during an answer sees as the text shimmering: the layer under the
    // scroll is rebuilt while the compositor is still moving it.
    //
    // The comparison is the segments themselves, not the container's revision. The
    // host appends text on nearly every frame of an answer, so a revision that
    // moves whenever the container does means the whole region — every step, every
    // already-settled character — is re-registered every frame, and each of those
    // is a repaint the reader sees as a flicker. The settled steps do not care that
    // the container grew: their ranges are the same nodes at the same offsets.
    //
    // The pending highlight is compared the same way and rewritten whenever it moved,
    // with no throttling. Throttling it was tried, to save the repaint of a long
    // queued region, and it was both ineffective — measured at the same 7–12ms a
    // frame with and without it — and wrong: a character that is queued but not yet
    // covered is drawn in its own colour, so any lag between the queue and this
    // highlight shows the answer arriving faster than it fades. Comparing the tail by
    // position was not enough to close that either: a character arriving in another
    // text node can land on the same offset the old tail had.
    for (let step = 0; step <= CHAT_REVEAL_STEPS; step += 1) {
      const list = buckets[step]
      const before = state.paintedStepRuns[step]
      const same = before !== undefined && before.length === list.length
        && list.every((segment, at) => {
          const held = before[at]
          return held !== undefined && held.startNode === segment.startNode
            && held.endNode === segment.endNode && held.start === segment.start && held.end === segment.end
        })
      state.paintedStepRuns[step] = list
      if (same) continue
      REVEAL_CLIP_STATS.drawn += list.length
      const ranges = list.map((segment) => new StaticRange({
        startContainer: segment.startNode,
        startOffset: segment.start,
        endContainer: segment.endNode,
        endOffset: segment.end,
      }))
      if (step === pendingSlot) {
        showPending(ranges)
        // What the pending highlight now covers: the whole queue, as this pass
        // read it. A covering drawn between frames adds to this.
        state.pendingCovered = state.pendingRuns.length
      } else showStep(step, ranges)
    }
    // Once a frame, after the steps are filled: another plugin may have
    // registered a highlight since the last one, and it would paint over these.
    keepLast()
    // What is on the page and not drawn, for the follow: what is left of the queue
    // after this frame drained it, plus what the frame took but has not started.
    // Counted here, where the loop above has already visited every run.
    state.pendingCharsCache = Math.max(0, backlog - drainedChars) + notStarted
    // Keep the frame loop running while anything is still waiting, not only while
    // something is mid-fade: the queue is advanced by this loop, so stopping it
    // with a queue left would freeze the answer at its head.
    if (state.liveRuns.length > 0 || state.pendingRuns.length > 0) scheduleFrame()
    else clearHighlights()
  }

  return { paint, cover }
}

/**
 * Install the reveal engine: the step rules' mark, the scan observer and the
 * paint frames.
 * @param ui - the object the bundle's features publish their handles on. The
 *   follow reads the reveal's backlog from it; see `pendingChars`.
 * @returns the disposer, or null when this browser cannot draw the fade at all.
 */
function createRevealEngine(ui = {}) {
  const registry = globalThis.CSS?.highlights
  const HighlightConstructor = globalThis.Highlight
  if (registry === undefined || registry === null || typeof HighlightConstructor !== 'function') return null

  // The step rules mount with the engine and go when it goes: they are the one
  // part of this bundle whose rules the browser re-matches over every element of
  // a streaming answer, so a page that shows no fade carries none.
  const stopSteps = mountRevealSteps()

  const state = createRevealState()
  for (const container of document.querySelectorAll(DOM.STREAMING)) state.historyContainers.add(container)

  /**
   * How many characters have arrived and been laid out but are not yet drawn.
   *
   * This is what the follow needs to know and cannot find out for itself: a
   * character the host has written takes its place on the column whether or not
   * its turn to fade has come, so to the follow an answer with a thousand
   * characters still in the queue looks exactly like one that is all on the
   * page. The two engines were independent, and that is the blank stretch the
   * reader saw while a paragraph that arrived in one batch was being drawn in.
   *
   * Counted in characters rather than pixels on purpose: the reveal never reads
   * layout, and a count is what it already holds. The follow turns it into a
   * distance with the height it measures a character to be.
   */
  /**
   * How many characters are on the page but not yet drawn.
   *
   * Read from what the last frame counted. The follow asks for it several times in
   * one of its frames — the spring's destination, the landing test, and every
   * growth — and counting meant walking both lists for each of those: with a
   * thousand queued and a thousand fading that is tens of thousands of steps a
   * frame, which is a stutter in a motion whose whole job is to be smooth. The
   * frame already visits every run, so it counts them there.
   *
   * A frame behind is harmless here: the follow is deciding where the column
   * should come down, and a batch that landed in between is one frame away from
   * being counted.
   */
  const pendingChars = () => state.pendingCharsCache
  /**
   * How many characters were written since this was last asked, and forgotten.
   *
   * The follow matches it against the column's growth to learn how tall a
   * character is. It is a tally and not a getter on purpose: a growth and a batch
   * are not one to one — several batches land in one frame, and a block's own fade
   * lands without one — so the follow takes whatever has piled up since it last
   * measured and starts the next interval from zero.
   */
  const takeLaidOutChars = () => {
    const taken = state.laidOutChars
    state.laidOutChars = 0
    return taken
  }
  ui.charFade = { pendingChars, takeLaidOutChars }

  const { clearHighlights, showStep, showPending, extendPending, keepLast } = createRevealHighlights(registry, HighlightConstructor)
  const publishRunColor = createRunColorPublisher()
  const { paint, cover } = createRevealPainter(state, { clearHighlights, showStep, showPending, extendPending, publishRunColor, keepLast })
  /**
   * Bring a mounted row in the way a written line arrives: swept left to right.
   *
   * A row is laid out whole by the host, so its characters are on the page before
   * any of them can be faded. Two ways in were tried and both read as the row
   * appearing at once, which is what the character fade exists not to be:
   *
   * - Queued character by character: the blank stretch this removes, measured at
   *   199 characters for a two-hundred-character opening.
   * - One opacity ramp on the row: the whole line came up evenly, which the reader
   *   read as a block switching on rather than as a line being written.
   *
   * A clip that travels across the row is neither: the line is uncovered from its
   * left edge, character by character in appearance, and the part not yet uncovered
   * is the line still being written. Measured in Chromium on real text, the sweep
   * leaves the row cut at about the fraction of the fade elapsed — the effect the
   * character fade gives, at the cost of one composited animation and no queue.
   *
   * Several rows in one batch are staggered a step apart, the way characters are,
   * so a batch that mounted three of them arrives as three lines in turn.
   */
  const riseBlock = (element, at = 0) => {
    if (typeof element.animate !== 'function') return
    element.animate(
      [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }],
      {
        duration: Math.max(1, CHAT_REVEAL_MS),
        delay: at * (CHAT_REVEAL_MS / CHAT_REVEAL_STEPS),
        // Linear: a sweep that eased would spend most of its time in the first and
        // last few characters, and the middle of the line would jump across.
        easing: 'linear',
        fill: 'backwards',
      },
    )
  }
  const scan = createRevealScanner(state, { publishRunColor, paint, cover, riseBlock })

  /**
   * Note the containers a fold is about to reflow. Pressing a thinking row is not
   * the model emitting characters, but the row it toggles lives inside a
   * container that still carries the streaming mark, and when the folded summary
   * happens to be a prefix of the expanded content the mutation looks exactly
   * like an append. The click is the only signal that tells them apart.
   */
  const rememberReaderFold = (event) => {
    const target = event.target
    if (!(target instanceof Element)) return
    // Written on the fade's clock, the same one the scan compares it against.
    const until = state.clock + CHAT_REVEAL_FOLD_QUIET_MS
    const own = target.closest(DOM.STREAMING)
    if (own !== null) state.foldQuietUntil.set(own, until)
    // The control that triggers a fold can live outside the container it
    // reflows, so the subtree is swept too — on clicks only: a key event's
    // target is often the whole body, and sweeping it would quiet every
    // streaming container on the page for one PageUp.
    if (event.type !== 'click') return
    for (const container of target.querySelectorAll(DOM.STREAMING)) state.foldQuietUntil.set(container, until)
  }

  // Only changes inside a streaming container are looked at: a DOM change
  // anywhere else (another plugin, the sidebar, a timer, the composer) triggers
  // no scan, and a change inside a container rescans only that one.
  const onRecords = (records) => {
    let everything = false
    const touched = new Set()
    const changes = new Map()
    // A stream writes many records onto few elements, and a summarisation writes
    // thousands; the answer for an element is resolved once and kept, so the
    // ancestor walk is paid per element rather than per record.
    const containerOf = new Map()
    for (const record of records) {
      // The streaming mark is watched too: a container is not always a newly
      // inserted node — the attribute can arrive on a div already on the page,
      // and missing it would miss the whole start of that answer.
      if (record.type === 'attributes') {
        everything = true
        continue
      }
      const target = record.target
      const element = target instanceof Element ? target : target.parentElement
      if (element === null) continue
      let container = containerOf.get(element)
      if (container === undefined) {
        container = element.closest(DOM.STREAMING)
        containerOf.set(element, container)
      }
      if (container !== null) {
        touched.add(container)
        const batch = changes.get(container)
        if (batch === undefined) changes.set(container, [record])
        else batch.push(record)
      }
      if (record.type !== 'childList' || everything) continue
      for (const added of record.addedNodes) {
        if (!(added instanceof Element)) continue
        if (added.matches(DOM.STREAMING) || added.querySelector(DOM.STREAMING) !== null) everything = true
      }
      for (const removed of record.removedNodes) {
        if (state.liveContainers.some((live) => live === removed || (removed instanceof Node && removed.contains(live)))) everything = true
      }
    }
    if (everything) scan(null)
    else if (touched.size > 0) scan(touched, changes)
  }
  const stopMutations = subscribeMutations(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributeFilter: ['data-streaming'],
    // A table or a code fence arrives in one heavy batch. The bus would hand a
    // batch that large over on the next task, and the browser would paint those
    // characters at full strength in between; this scan has to run inside the
    // batch that carried them so they are at their faintest step before that
    // paint. Without it the reader sees the whole block flash solid for a frame.
    beforePaint: true,
  }, onRecords)
  document.addEventListener('click', rememberReaderFold, true)
  document.addEventListener('keydown', rememberReaderFold, true)
  scan(null)

  return () => {
    stopMutations()
    document.removeEventListener('click', rememberReaderFold, true)
    document.removeEventListener('keydown', rememberReaderFold, true)
    if (state.cancelPaintFrame !== null) state.cancelPaintFrame()
    state.cancelPaintFrame = null
    clearHighlights()
    for (const container of document.querySelectorAll('[' + REVEAL_RUN_ATTR + ']')) {
      container.removeAttribute(REVEAL_RUN_ATTR)
      container.style.removeProperty(REVEAL_COLOR_VAR)
    }
    stopSteps()
    delete ui.charFade
  }
}
