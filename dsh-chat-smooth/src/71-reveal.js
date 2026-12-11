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

  const clearHighlights = () => {
    for (let step = 0; step < CHAT_REVEAL_STEPS; step += 1) {
      if (highlights[step] === null) continue
      registry.delete(REVEAL_HIGHLIGHT_PREFIX + step)
      highlights[step] = null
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

  return { clearHighlights, showStep }
}

/**
 * Publish an element's own colour to the fade's variable.
 *
 * What matters is the colour the markdown layer actually paints — a link's
 * token, a syntax token, a list marker — not what this module last wrote. The
 * computed colour is read once per element and read again only when what decides
 * it changes: the element's own class and the page's light or dark theme. An
 * inherited colour already is its colour, so nothing is written then: an inline
 * style is a style invalidation.
 */
function createRunColorPublisher() {
  const readUnder = new WeakMap()
  return (element) => {
    if (element === null || !element.isConnected) return
    const decidedBy = (document.body.hasAttribute(DOM.DARK) ? 'dark ' : 'light ') + (element.getAttribute('class') ?? '')
    if (readUnder.get(element) === decidedBy) return
    readUnder.set(element, decidedBy)
    if (!element.hasAttribute(REVEAL_RUN_ATTR)) element.setAttribute(REVEAL_RUN_ATTR, '')
    const style = getComputedStyle(element)
    const color = style.color
    if (style.getPropertyValue(REVEAL_COLOR_VAR).trim() === color) return
    element.style.setProperty(REVEAL_COLOR_VAR, color)
  }
}

/** The frame loop, with the engine's timestamps in `state`. */
function createRevealPainter(state, hooks) {
  const { clearHighlights, publishRunColor, showStep } = hooks

  /**
   * The main thread is full: the segments in hand are settled, and new
   * characters arrive at full strength for a while. The fade would not paint
   * smoothly anyway, and its per-frame work is stacked on what is already slow.
   */
  const revealYield = () => {
    // The deadline is written on the fade's own clock, the one `paint` advances
    // and the scan reads. A wall-clock deadline compared against that clock is
    // never reached — the clock starts at zero and gains at most 32 ms a frame —
    // so one yielding would silently end the fade for the rest of the session.
    state.yieldUntil = state.clock + CHAT_REVEAL_YIELD_MS
    state.slowFrames = 0
    state.liveRuns.length = 0
    clearHighlights()
  }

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
        paint(now, true)
      },
    })
  }

  const paint = (now, fromFrame) => {
    state.cancelPaintFrame = null
    // The fade runs on a clock of its own, advanced by one bounded slice a frame.
    // A long task, a GC pause or a heavy paint hands the wall clock a couple of
    // hundred milliseconds; spending that here would age every queued character
    // at once, which is the catch-up lurch a reader sees as the answer being
    // dumped. The stall is repaid over the frames that follow instead.
    //
    // It advances even with nothing queued, because the deadlines written on it —
    // a yield, a fold's quiet — have to come round while an answer is still
    // arriving and nothing of it is being painted. A page that was hidden simply
    // does not advance it: the clock is a budget of drawn time, and a stretch
    // nobody watched is not part of it.
    const previousFrameAt = state.lastFrameAt
    state.lastFrameAt = now
    const gap = previousFrameAt === 0 ? 0 : now - previousFrameAt
    if (gap > 0 && gap < CHAT_REVEAL_HIDDEN_GAP_MS) state.clock += Math.min(gap, CHAT_REVEAL_MAX_FRAME_STEP_MS)
    if (fromFrame && gap > CHAT_REVEAL_SLOW_FRAME_MS && gap < CHAT_REVEAL_HIDDEN_GAP_MS) state.slowFrames += 1
    else if (fromFrame && gap > 0) state.slowFrames = 0
    if (state.slowFrames >= CHAT_REVEAL_SLOW_FRAME_RUN) {
      revealYield()
      return
    }
    if (state.liveRuns.length === 0) {
      clearHighlights()
      return
    }
    /** The segment each step has already drawn this frame; a following segment that touches it is merged in. */
    const drawn = new Array(CHAT_REVEAL_STEPS).fill(null)
    const buckets = []
    for (let step = 0; step < CHAT_REVEAL_STEPS; step += 1) buckets.push([])
    /** Live segments are compacted in place: splice would move every later element. */
    let kept = 0
    let lastContainer = null
    let lastEntryIndex = 0
    for (let index = 0; index < state.liveRuns.length; index += 1) {
      const run = state.liveRuns[index]
      if (run === undefined) continue
      // Age is read on the fade's own clock: an arrival stamped ahead of it waits
      // its turn instead of appearing already settled.
      const age = state.clock - run.bornAt
      // Done: it is as solid as the text around it and needs no highlight.
      if (age >= CHAT_REVEAL_MS) continue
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
      const element = firstEntry.node.parentElement
      if (element !== run.colorElement) {
        publishRunColor(element)
        run.colorElement = element
      }

      const step = age <= 0 ? 0 : Math.floor((age / CHAT_REVEAL_MS) * CHAT_REVEAL_STEPS)
      const bucket = buckets[step]
      if (bucket === undefined) continue
      const previous = drawn[step]
      if (previous !== null && lastNode === firstEntry.node && previous.endNode === firstEntry.node && previous.end === start) {
        previous.end = lastEnd
        continue
      }
      const segment = { startNode: firstEntry.node, start, endNode: lastNode, end: lastEnd }
      drawn[step] = segment
      bucket.push(segment)
    }
    state.liveRuns.length = kept
    for (let step = 0; step < CHAT_REVEAL_STEPS; step += 1) {
      const list = buckets[step]
      const ranges = list.map((segment) => new StaticRange({
        startContainer: segment.startNode,
        startOffset: segment.start,
        endContainer: segment.endNode,
        endOffset: segment.end,
      }))
      showStep(step, ranges)
    }
    if (state.liveRuns.length > 0) scheduleFrame()
    else clearHighlights()
  }

  return paint
}

/**
 * Install the reveal engine: the step rules' mark, the scan observer and the
 * paint frames.
 * @returns the disposer, or null when this browser cannot draw the fade at all.
 */
function createRevealEngine() {
  const registry = globalThis.CSS?.highlights
  const HighlightConstructor = globalThis.Highlight
  if (registry === undefined || registry === null || typeof HighlightConstructor !== 'function') return null

  // The step rules mount with the engine and go when it goes: they are the one
  // part of this bundle whose rules the browser re-matches over every element of
  // a streaming answer, so a page that shows no fade carries none.
  const stopSteps = mountRevealSteps()

  const state = createRevealState()
  for (const container of document.querySelectorAll(DOM.STREAMING)) state.historyContainers.add(container)

  const { clearHighlights, showStep } = createRevealHighlights(registry, HighlightConstructor)
  const publishRunColor = createRunColorPublisher()
  const paint = createRevealPainter(state, { clearHighlights, showStep, publishRunColor })
  const scan = createRevealScanner(state, { publishRunColor, paint })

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
  }
}
