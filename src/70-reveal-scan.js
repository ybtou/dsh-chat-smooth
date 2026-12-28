/**
 * The token reveal: new characters arrive faint and settle to their own colour.
 *
 * The reveal is a change of the text's own alpha, not a swap of colours.
 * `::highlight()` accepts no opacity, so the alpha rides on `color`, one rule per
 * step, written in the stylesheet. How many steps there are — and why — is said
 * where the rules are built, in 05-styles.js; every step is another rule the page
 * re-matches.
 *
 * The engine keeps its scope inside the streaming containers: the observer only
 * looks at what changes inside one, and a container that is not streaming is
 * never scanned.
 */
/** The fade's length; characters arrive many per second, so a fade as short as an entrance's reads as a swap. */
const CHAT_REVEAL_MS = motionMs('--dsh-claude-duration-stream-fade')
/**
 * The reveal follows how fast the answer is actually arriving, the way the reference
 * stream renderer does — `useSmoothStreamContent` in `Laplace-bit/dsh-smooth-stream`,
 * whose `silky` preset these numbers are.
 *
 * What that buys over a fixed curve: the pace the reader sees is the pace the model
 * is writing at. A slow stream is drawn a character at a time and never feels
 * hurried; a fast one is worked off at close to its own rate and never falls behind.
 * A fixed curve cannot do both — tuned slow enough for a careful answer, it leaves a
 * fast one queued for seconds.
 *
 * The queue is a small jitter buffer: the reveal keeps a cushion of waiting
 * characters, follows the arrival rate through it, and drains the cushion rather
 * than sprinting through it the moment a chunk arrives. A frame's fractional
 * remainder carries in `queueDebt`, so a rate below one character a frame still
 * advances evenly instead of pausing until a whole character has been earned.
 */
const CHAT_REVEAL_MIN_CPS = 8
/**
 * The shortest a character's fade is ever compressed to.
 *
 * Two frames. Reached only on the burst path: at the 400 ceiling a streamed answer takes seven
 * characters a frame, which is a fifty-five millisecond fade and never gets near this. A block
 * mounted whole takes up to ninety, and a nine-millisecond fade is not a fade at all — the
 * brightening would have no frame in which it is drawn.
 */
const CHAT_REVEAL_MIN_FADE_MS = 33

/**
 * How many characters may be mid-fade at once.
 *
 * This is the constraint that actually costs something. Every character being drawn is a range
 * in one of the step highlights, and a highlight's cost is its ranges — a code block went from
 * a handful of ranges to fifteen hundred in the frame it was coloured, measured at 74 ms. So
 * the ceiling is set on the count in flight, not on a rate: a rate says how fast characters are
 * taken from the queue, and what the page pays depends on how many have started and not yet
 * finished.
 *
 * It is also what keeps the fade *sequential*. A character rests in each of the sixteen steps
 * for `fadeMs / 16`; two characters closer together than that share a step, and a step is what
 * the eye reads as one instant. Holding the count in flight at a constant while the rate rises
 * means the fade gets shorter instead of the characters piling into one step. Measured at 22:
 * a fast stream's worst step held 8% of what was visible, against 33% before.
 *
 * The rate ceiling is derived from this and the shortest fade (`CHAT_REVEAL_MIN_FADE_MS`), so
 * there is one number to reason about rather than two that can disagree.
 */
const CHAT_REVEAL_MAX_IN_FLIGHT_CHARS = 22
/**
 * The fastest the queue is drained.
 *
 * 400, and it has to stay near here: the count in flight and this are two faces of one number,
 * and raising it is not free. It was raised to 1294 — the value `IN_FLIGHT × 1000 / MIN_FADE`
 * works out to — and the answer then drained at twenty-one characters a frame, so a two-hundred
 * character reply was over in a tenth of a second and the fade never appeared. A rate ceiling
 * is what the reader sees as the answer being written; the cost ceiling below only says how
 * many ranges the page will stand.
 *
 * At 400 the frame takes about seven characters, so the fade sits at fifty-five milliseconds —
 * comfortably above the floor, which is why the floor never binds while an answer streams. It
 * binds only on the burst path, where a block mounted whole is drained far faster on purpose.
 */
const CHAT_REVEAL_MAX_FLUSH_CPS = 400
/** The pace the reveal starts at, before any arrival has been measured. */
const CHAT_REVEAL_SEED_CPS = 28
/**
 * How much recent output the arrival pace is averaged over. A single emissive
 * sample (one chunk's characters divided by the gap before it) is too noisy to
 * pace a fade: one late chunk reads as a very slow model, one early chunk as a
 * burst. A sliding window keeps the average through both a slow stream and
 * periodic pauses, so the service rate does not swing with the last gap.
 */
const CHAT_REVEAL_RATE_WINDOW_MS = 1500
/** A gap past this begins a new writing stretch; the learned pace is kept. */
const CHAT_REVEAL_RATE_RESET_MS = 1500
/** Past this the previous answer has finished; the next arrival starts fresh. */
const CHAT_REVEAL_STREAM_RESET_MS = 2000
/** The minimum backlog the reveal sits behind without catching up. */
const CHAT_REVEAL_LIVE_LAG_CHARS = 32
/** How quickly a backlog past that ceiling is closed. */
const CHAT_REVEAL_CATCHUP_SECONDS = 0.15
/** How long after the last arrival the answer still counts as being written. */
const CHAT_REVEAL_ACTIVE_WINDOW_MS = 280
/**
 * The cushion of queued characters the fade keeps in hand, measured in time at the
 * current arrival pace. Without it every chunk is drained before the next arrives
 * and the reader sees the text stop and start with the network. With it the reveal
 * keeps a steady pace across short pauses; the cushion is gradually rebuilt while
 * the model writes and is released after the answer stops.
 */
const CHAT_REVEAL_BUFFER_MS = 550
const CHAT_REVEAL_BUFFER_MAX_MS = 1200
const CHAT_REVEAL_BUFFER_MIN_CHARS = 6
const CHAT_REVEAL_BUFFER_MAX_CHARS = 160
/** How strongly the cushion error steers the pace. */
const CHAT_REVEAL_BUFFER_GAIN = 0.2
/** When the cushion is badly short, the fade slows further to refill it quickly. */
const CHAT_REVEAL_BUFFER_REFILL_GAIN = 0.4
const CHAT_REVEAL_BUFFER_REFILL_DEPTH = 0.25
/** Backlog past the cushion by this much starts the emergency catch-up. */
const CHAT_REVEAL_BUFFER_MARGIN_CHARS = 16
/** The observed gap raises the cushion to this factor plus margin, up to the cap. */
const CHAT_REVEAL_JITTER_FACTOR = 1.15
const CHAT_REVEAL_JITTER_MARGIN_MS = 100
const CHAT_REVEAL_JITTER_DECAY_MS = 3000
/** Gaps past the longest cushion are stalls: record them no further as jitter. */
const CHAT_REVEAL_JITTER_MAX_GAP_MS = CHAT_REVEAL_BUFFER_MAX_MS
/** Once quiet this long the remaining tail drains faster instead of trailing. */
const CHAT_REVEAL_IDLE_DRAIN_MS = 900
/** The pace an idle queue drains at, as a floor and as a multiple of the arrival rate. */
const CHAT_REVEAL_IDLE_CPS = 140
const CHAT_REVEAL_IDLE_MULTIPLE = 1.8

/** The jitter cushion in milliseconds: at least the base, enlarged by a recent gap. */
function revealBufferMs(jitterPeakMs) {
  return Math.max(
    CHAT_REVEAL_BUFFER_MS,
    Math.min(
      CHAT_REVEAL_BUFFER_MAX_MS,
      jitterPeakMs * CHAT_REVEAL_JITTER_FACTOR + CHAT_REVEAL_JITTER_MARGIN_MS,
    ),
  )
}

/** The queued characters the fade aims to keep in hand at a given arrival pace. */
function revealTargetBacklog(baseCps, jitterPeakMs) {
  return Math.min(
    CHAT_REVEAL_BUFFER_MAX_CHARS,
    Math.max(
      CHAT_REVEAL_BUFFER_MIN_CHARS,
      Math.round((baseCps * revealBufferMs(jitterPeakMs)) / 1000),
    ),
  )
}
/** Folding rewrites a still-streaming container; skip it until the host's mutations settle. */
const CHAT_REVEAL_FOLD_QUIET_MS = 400
/** Oversized batches are cut to what the queue can hold, not shown whole. */
const CHAT_REVEAL_BURST_LIMIT = 10000
/**
 * Bound all overlapping batches together, before allocating character segments.
 *
 * This was 2048, and it is what made a code block appear faster than it faded: a
 * block arriving while a long paragraph had already filled the queue was cut to
 * whatever room was left, and the rest was shown solid. Measured with the real
 * artifact, a 40-line block on an empty queue faded entirely, the same block on a
 * queue of 1693 lost 54% of its characters to solid, and on a full queue lost all
 * of them — the block never passed through the fade at all.
 *
 * The ceiling is now far higher because it costs little to be wrong here: a run is
 * a stretch of characters inside one text node, so the per-frame work grows with
 * the number of text nodes a block has, not with its characters.
 */
const CHAT_REVEAL_ACTIVE_LIMIT = 12000
/**
 * The queue depth at which a mounted block stops waiting its turn.
 *
 * Prose arrives a few characters a frame and is faded at a reader's pace. A code fence
 * or a table arrives whole, in one batch of a few thousand, and at that pace it stays
 * in the queue for seconds — measured at 2690 characters for a 120-line block, still
 * half of it waiting a second and a half later, while the prose after the block kept
 * piling on behind it.
 *
 * Past this depth the queue is cleared in `CHAT_REVEAL_BURST_SECONDS` instead of at a
 * rate, so the block lands quickly and the prose that follows it resumes its own pace.
 */
const CHAT_REVEAL_BURST_BACKLOG = 480
const CHAT_REVEAL_BURST_SECONDS = 0.5
/**
 * The most characters one frame may take off the queue while a burst is clearing.
 *
 * A burst is still drawn rather than appearing in one piece, so what the reader sees
 * is the block filling in over a few frames. This is a count per frame, not a rate
 * per second: a rate is spent over the frame's length, so on a 120 Hz display each
 * frame is half as long and the same rate clears the queue half as fast — measured
 * on a 300 Hz page, where a rate of 5400 characters a second revealed thirteen
 * characters a frame and a two-thousand-character block never emptied. Ninety a
 * frame is about a line and a half: fast enough that a long block does not linger,
 * slow enough that it reads as the block arriving.
 */
const CHAT_REVEAL_BURST_PER_FRAME = 90
/** The frame length the count above was sized for. */
const CHAT_REVEAL_BURST_FRAME_MS = 16.7
/**
 * The fewest and the most characters one frame may start while the answer is being
 * written.
 *
 * Characters taken in one frame fade together, so this is how many may fade
 * together: at least two, so a short frame on a fast display still starts
 * something; at most four, which at a third of a second of fade keeps about a
 * line's worth on screen mid-fade and no more. A stream faster than four a frame
 * waits its turn — the queue grows past the live lag, and from there it is a
 * backlog and drains by the burst rule.
 */
const CHAT_REVEAL_START_CAP_MIN = 2
const CHAT_REVEAL_START_CAP_MAX = 4
/**
 * How far behind the queue is, in characters, for every character a frame may take
 * on top of the reader's pace.
 *
 * The start cap above is a reader's pace for an answer that is keeping up, and only
 * for one. An opening batch — a paragraph in a single chunk — is covered whole, and
 * at four a frame against a model writing three it closed by one a frame: measured,
 * two hundred characters left the reveal three seconds behind, every character after
 * them drawn into a queue that never shrank.
 *
 * Sixteen behind earns one more a frame. A line or so ahead (forty characters) draws
 * two or three more; a paragraph ahead (two hundred) a dozen. Read off the backlog
 * rather than the catch-up rate, which for any real backlog is thousands a second —
 * a bound that never binds.
 */
const CHAT_REVEAL_CATCHUP_PER_FRAME = 4
/** The floor: past the lag, a frame always closes more than the reader's pace would. */
const CHAT_REVEAL_CATCHUP_CAP_MIN = 5
/**
 * The ceiling: a backlog closes at a few lines a frame, never as one piece.
 *
 * Raised from sixteen when rows stopped taking their own fade: a batch mounted whole
 * now goes through the queue like any other text, and at sixteen a frame a
 * two-hundred-character opening took twenty-five frames to clear with its opening
 * stretch blank throughout. Forty a frame closes it in five.
 */
const CHAT_REVEAL_CATCHUP_CAP_MAX = 40
/**
 * The largest slice of elapsed time one frame's fade clock may advance.
 *
 * The fade's age is measured on a clock this engine advances itself, not on
 * `performance.now()`: a long task, a GC pause or a heavy paint otherwise hands
 * the next frame a couple of hundred milliseconds at once, every queued
 * character jumps forward in age together, and the answer reads as if it had
 * been dumped.
 *
 * The clamp is per frame, so it has to be read against the frame rate it runs
 * at. At 60 Hz, 32 ms is two frames' worth and a 360 ms fade takes 360 ms. During
 * a tool call the host's frames take 50 ms and more: the same clamp then gives a
 * fade of twelve frames, which is over two seconds of text standing half
 * transparent — measured, a 60-character answer went from 1486 ms to 2216 ms with
 * 50 ms of work per frame, and that is what a reader sees as the answer stalling.
 *
 * So the clock follows the frame rate the page is actually achieving: a frame
 * that took 120 ms advances the fade by 120 ms, minus a little so that a single
 * hitch does not read as a jump. A stall past HIDDEN_GAP is a hidden page and
 * counts for nothing, as before.
 */
const CHAT_REVEAL_MAX_FRAME_STEP_MS = 32
/** Past this, a frame's slice is followed as it is: the page is slow, not hitching. */
const CHAT_REVEAL_SLOW_FRAME_MS = 48
/** A gap this long is a hidden page (rAF stopped), not a busy main thread. */
const CHAT_REVEAL_HIDDEN_GAP_MS = 1000
/** The most characters the rewritten middle may hold and still be diffed. */
const CHAT_REVEAL_REWRITE_DIFF_BUDGET = 4096
/** The most characters a diffed rewrite may add and still animate. */
const CHAT_REVEAL_LOCAL_REWRITE_LIMIT = 64
/**
 * How far apart two text indices' node counts may be and still be compared node by
 * node.
 *
 * The comparison pairs the n-th node of one with the n-th of the other, which is
 * right while the text is cut much the same way. Colouring a code block turns one
 * node into thousands, so nothing pairs and the whole block reads as rewritten.
 * Past this gap the common prefix is found in the text instead.
 */
const CHAT_REVEAL_RECUT_NODES = 64

/**
 * Which blocks of a streaming container are on screen right now.
 *
 * The reveal registers one range per queued or fading run, and a long answer holds hundreds of
 * blocks whose text is far outside the window. Every registered range costs a style match and a
 * repaint each frame while drawing nothing anyone can see, so a block that is off screen simply
 * does not get one.
 *
 * An IntersectionObserver answers this without laying anything out; asking the DOM per text node
 * would put a forced layout inside the very frame this is meant to shorten. A block the observer
 * has not reported yet counts as visible, so nothing vanishes on the frame a block first appears.
 */
/** Start watching one container child, so its off-screen stretches can be skipped. */
function observeRevealBlock(state, block) {
  if (typeof IntersectionObserver !== 'function') return
  if (state.knownBlocks.has(block)) return
  if (state.blockObserver === null) {
    state.blockObserver = new IntersectionObserver((records) => {
      for (const record of records) {
        state.knownBlocks.add(record.target)
        if (record.isIntersecting) state.visibleBlocks.add(record.target)
        else state.visibleBlocks.delete(record.target)
      }
    }, { rootMargin: '400px 0px' })
  }
  state.blockObserver.observe(block)
}

/** Whether a block is worth drawing this frame. Unknown blocks are drawn: never hide text. */
function revealBlockVisible(state, block) {
  if (block === null || block === undefined) return true
  if (!state.knownBlocks.has(block)) return true
  return state.visibleBlocks.has(block)
}

function createRevealState() {
  return {
    liveRuns: [],
    historyContainers: new WeakSet(),
    textSnapshots: new WeakMap(),
    foldQuietUntil: new WeakMap(),
    liveContainers: [],
    /** Containers currently carrying the pending-highlight scope mark. */
    markedContainers: new Set(),
    /** Parent elements that still own at least one visible fading run. */
    liveColorElements: new Set(),
    /** Off-screen blocks watched only while this engine is installed. */
    visibleBlocks: new WeakSet(),
    knownBlocks: new WeakSet(),
    blockObserver: null,
    /**
     * The fade's own clock, advanced a bounded slice per painted frame. Every
     * arrival is stamped on it, so a frame that overruns its budget cannot hand
     * the next one a couple of hundred milliseconds of fade at once.
     */
    clock: 0,
    lastFrameAt: 0,
    /**
     * Characters that have arrived but whose turn has not come, in document order.
     *
     * This is a queue, not a set of appointments: every frame takes the first N of
     * them and starts their fade. Appointments were the earlier model — each
     * character was given a start time when it was scanned — and a burst is several
     * scans inside one frame, so every one of them read the same clock and the
     * batches faded in parallel, out of order. A queue cannot: the head is the next
     * character in the text, whatever else arrived alongside it.
     */
    pendingRuns: [],
    /** The fraction of a character the queue has earned but not yet spent. */
    queueDebt: 0,
    /**
     * How many runs of the queue the pending highlight was last drawn with. The
     * covering a scan draws between frames adds to that highlight when it is still
     * holding the queue, and rebuilds it when it is not.
     */
    pendingCovered: 0,
    /** Recent arrivals used to average the writing pace without chasing one gap. */
    arrivalSamples: [],
    arrivalChars: 0,
    /** How fast the answer is arriving, in characters a second. */
    arrivalCps: CHAT_REVEAL_SEED_CPS,
    /** Largest recent inter-arrival gap; raises the cushion when output is bursty. */
    jitterPeakMs: 0,
    /** When the last character arrived. */
    lastArrivalAt: 0,
    cancelPaintFrame: null,
    /** What each step's highlight held on the last paint, so an unchanged step is not redrawn. */
    paintedStepRuns: [],
    /** The conversation the state belongs to; a new one makes everything on the page history. */
    sessionId: null,
  }
}

function isHighSurrogate(code) {
  return code >= 0xd800 && code <= 0xdbff
}

function isLowSurrogate(code) {
  return code >= 0xdc00 && code <= 0xdfff
}

/** The characters two strings share at their front; never splits a UTF-16 surrogate pair. */
function commonHead(left, right) {
  const limit = Math.min(left.length, right.length)
  let shared = 0
  if (left.length <= right.length && right.startsWith(left)) shared = left.length
  else if (right.length <= left.length && left.startsWith(right)) shared = right.length
  else {
    while (shared < limit && left.charCodeAt(shared) === right.charCodeAt(shared)) shared += 1
  }
  if (shared > 0 && isHighSurrogate(left.charCodeAt(shared - 1))
    && ((shared < left.length && isLowSurrogate(left.charCodeAt(shared))) || (shared < right.length && isLowSurrogate(right.charCodeAt(shared))))) {
    shared -= 1
  }
  return shared
}

/** The characters two strings share at their end; never splits a surrogate pair. */
function commonTail(left, right) {
  const limit = Math.min(left.length, right.length)
  let shared = 0
  if (left.length <= right.length && left.endsWith(right) && right.endsWith(left)) shared = left.length
  else if (right.length <= left.length && left.endsWith(right)) shared = right.length
  else {
    while (shared < limit && left.charCodeAt(left.length - 1 - shared) === right.charCodeAt(right.length - 1 - shared)) shared += 1
  }
  if (shared > 0 && isLowSurrogate(left.charCodeAt(left.length - shared))
    && ((shared < left.length && isHighSurrogate(left.charCodeAt(left.length - 1 - shared))) || (shared < right.length && isHighSurrogate(right.charCodeAt(right.length - 1 - shared))))) {
    shared -= 1
  }
  return shared
}

/** The entry a character offset falls in. */
function revealEntryAt(entries, offset) {
  let low = 0
  let high = entries.length - 1
  let found = 0
  while (low <= high) {
    const middle = (low + high) >> 1
    const entry = entries[middle]
    if (entry.start <= offset) {
      found = middle
      low = middle + 1
    } else {
      high = middle - 1
    }
  }
  return found
}

/** The text a container held between two offsets, read off its nodes. */
function revealTextSlice(entries, from, until) {
  let text = ''
  for (let index = revealEntryAt(entries, from); index < entries.length; index += 1) {
    const entry = entries[index]
    if (entry.start >= until) break
    const begin = Math.max(from, entry.start)
    const end = Math.min(until, entry.start + entry.data.length)
    text += entry.data.slice(begin - entry.start, end - entry.start)
  }
  return text
}

/** rc.3 TextShimmer renders an inert, aria-hidden copy beside its real words; hidden and inert subtrees are never revealed. */
function revealSkipsSubtree(node) {
  if (node.hasAttribute('hidden') || node.hasAttribute('inert') || node.hasAttribute('data-shimmer-text')) return true
  return node.getAttribute('aria-hidden') === 'true'
}

/** Walk a container's text nodes once, which only a structural change pays for. */
function readContainerEntries(state, container) {
  const entries = []
  let length = 0
  // A tool call or service report is a status display, not answer prose. The host
  // rewrites it whole whenever it updates, so those subtrees are skipped before
  // descending. Asking the container once avoids a closest() walk per text node.
  const skipped = container.querySelectorAll(DOM.PROCESS_BODY)
  const skip = skipped.length === 0 ? null : new Set(skipped)
  // Every entry carries the container child it lives under, so the painter can
  // ask whether that block is on screen without walking ancestors.
  const collect = (node, block) => {
    for (const child of node.childNodes) {
      const type = child.nodeType
      if (type === 3) {
        entries.push({ node: child, start: length, data: child.data, block })
        length += child.data.length
      } else if (type === 1 && (skip === null || !skip.has(child)) && !revealSkipsSubtree(child)) {
        const own = block === null ? child : block
        if (block === null) observeRevealBlock(state, child)
        collect(child, own)
      }
    }
  }
  collect(container, null)
  return { length, entries, text: null }
}

/**
 * Reuse the text index when every record only grew the last node's text.
 *
 * A streaming answer appends to one text node, so this is the batch that matters
 * most: the walk over the whole container's text nodes is paid once per
 * structural change instead of once per piece of a stream, and a long answer
 * would otherwise be re-walked from its first character on every arrival.
 *
 * The last entry is replaced in the shared index, so the snapshot's own length
 * is read before the call and the returned length is the new one.
 * @returns the updated snapshot, or null when the batch is anything else.
 */
function appendRevealSnapshot(previous, records) {
  if (previous === undefined || records === undefined || records.length === 0) return null
  const index = previous.entries.length - 1
  const tail = previous.entries[index]
  if (tail === undefined) return null
  for (const record of records) {
    if (record.type !== 'characterData' || record.target !== tail.node) return null
  }
  const data = tail.node.data
  // A node whose text was rewritten rather than appended takes the slow path:
  // the common prefix of the two texts is not the whole old text. An unchanged
  // text is not an append either — it carries no new characters, and treating it
  // as one would skip the comparison that tells a rewrite apart.
  if (data.length <= tail.data.length) return null
  if (!data.startsWith(tail.data)) return null
  previous.entries[index] = { node: tail.node, start: tail.start, data, block: tail.block }
  return {
    length: tail.start + data.length,
    entries: previous.entries,
    text: typeof previous.text === 'string' ? previous.text + data.slice(tail.data.length) : null,
  }
}

/** The joined text of a snapshot, cached until that snapshot changes. */
function revealSnapshotText(snapshot) {
  if (typeof snapshot.text === 'string') return snapshot.text
  let text = ''
  for (const entry of snapshot.entries) text += entry.data
  snapshot.text = text
  return text
}

/**
 * Account for one batch of newly arrived characters: update the sliding arrival
 * pace and remember the largest recent gap so the fade can keep a cushion for it.
 *
 * The window average is taken from the boundary sample, not from its characters:
 * what arrived before the window opened is not part of the interval the window
 * spans. A gap longer than the window ends the sample history but keeps the pace
 * learned before it, so a resumed answer does not start at the slow floor.
 */
function noteRevealArrival(state, chars, arrivedAt) {
  if (chars <= 0) return
  const previousAt = state.lastArrivalAt
  if (previousAt > 0) {
    const gapMs = Math.max(0, arrivedAt - previousAt)
    if (gapMs > CHAT_REVEAL_STREAM_RESET_MS) {
      state.arrivalSamples = [{ at: arrivedAt, chars }]
      state.arrivalChars = chars
      state.jitterPeakMs = 0
      state.lastArrivalAt = arrivedAt
      return
    }
    const decayed = state.jitterPeakMs * Math.exp(-gapMs / CHAT_REVEAL_JITTER_DECAY_MS)
    state.jitterPeakMs = gapMs <= CHAT_REVEAL_JITTER_MAX_GAP_MS ? Math.max(decayed, gapMs) : decayed
    if (gapMs > CHAT_REVEAL_RATE_RESET_MS) {
      state.arrivalSamples = [{ at: arrivedAt, chars }]
      state.arrivalChars = chars
    } else {
      state.arrivalSamples.push({ at: arrivedAt, chars })
      state.arrivalChars += chars
      const cutoff = arrivedAt - CHAT_REVEAL_RATE_WINDOW_MS
      while (state.arrivalSamples.length > 2 && state.arrivalSamples[1].at < cutoff) {
        const dropped = state.arrivalSamples.shift()
        state.arrivalChars -= dropped.chars
      }
      const oldest = state.arrivalSamples[0]
      if (oldest !== undefined) {
        const span = arrivedAt - oldest.at
        if (span > 0) {
          const measured = ((state.arrivalChars - oldest.chars) * 1000) / span
          state.arrivalCps = Math.max(
            CHAT_REVEAL_MIN_CPS,
            Math.min(CHAT_REVEAL_MAX_FLUSH_CPS * 3, measured),
          )
        }
      }
    }
  } else {
    state.arrivalSamples = [{ at: arrivedAt, chars }]
    state.arrivalChars = chars
  }
  state.lastArrivalAt = arrivedAt
}

/**
 * The scan's entry point: compare the streaming containers against their last
 * snapshots and queue the characters that just appeared.
 */
function createRevealScanner(state, hooks) {
  return (only, changes) => {
    // Stamped on the fade's own clock, never on the wall clock: a frame that ran
    // long would otherwise stamp a whole arrival into the past and hand the next
    // paint a batch of characters already aged out of their fade.
    const now = state.clock
    // A new conversation is not a stream: everything already on the page is
    // history, and nothing of it arrives character by character. Without this a
    // restored session's answer — mounted whole, in one batch — would fade in as
    // if it were being written, which reads as the transcript flickering as it
    // comes back.
    const session = conversationSessionId()
    // Only a real id starts a conversation: the value is absent while the chat
    // area is unmounted, and treating that gap as a switch would reset the state
    // again as soon as the area came back.
    if (session !== null && session !== state.sessionId) {
      state.sessionId = session
      state.liveRuns.length = 0
      state.pendingRuns.length = 0
      state.queueDebt = 0
      state.pendingCovered = 0
      state.arrivalSamples = []
      state.arrivalChars = 0
      state.arrivalCps = CHAT_REVEAL_SEED_CPS
      state.jitterPeakMs = 0
      state.lastArrivalAt = 0
      state.textSnapshots = new WeakMap()
      state.foldQuietUntil = new WeakMap()
      state.liveContainers = []
      state.visibleBlocks = new WeakSet()
      state.knownBlocks = new WeakSet()
      if (state.blockObserver !== null) {
        state.blockObserver.disconnect()
        state.blockObserver = null
      }
      // The fade clock keeps running across a switch: it is a monotonic budget of
      // drawn time, and a fold's quiet deadline written on it would land in the
      // past if it were put back to zero.
      state.lastFrameAt = 0
      for (const container of streamingContainers()) state.historyContainers.add(container)
      hooks.paint(performance.now(), true)
    }
    let containers
    if (only === null) {
      // rc.3 marks both the answer root and its reasoning summary with
      // data-streaming. Only the outermost is a reveal container; the nested
      // summary is part of the same text and must not be indexed twice.
      containers = streamingContainers()
      // A container that left the list is not necessarily finished: a short
      // answer loses the streaming mark a moment after its last characters, while
      // the runs queued for them are still fading. Dropping those runs here would
      // light the tail of the answer in one go. The snapshot and the runs go with
      // the last of them, on a later pass.
      const live = new Set(containers)
      const vanished = new Set()
      /** Containers still fading after the mark left; kept so the painter can find their runs. */
      const draining = []
      for (const gone of state.liveContainers) {
        if (live.has(gone)) continue
        if (state.liveRuns.some((run) => run.container === gone)
          || state.pendingRuns.some((run) => run.container === gone)) {
          draining.push(gone)
          continue
        }
        state.textSnapshots.delete(gone)
        vanished.add(gone)
      }
      if (vanished.size > 0) {
        let kept = 0
        for (let index = 0; index < state.liveRuns.length; index += 1) {
          const run = state.liveRuns[index]
          if (run === undefined || vanished.has(run.container)) continue
          state.liveRuns[kept] = run
          kept += 1
        }
        state.liveRuns.length = kept
        let queued = 0
        for (let index = 0; index < state.pendingRuns.length; index += 1) {
          const run = state.pendingRuns[index]
          if (run === undefined || vanished.has(run.container)) continue
          state.pendingRuns[queued] = run
          queued += 1
        }
        state.pendingRuns.length = queued
      }
      // The list keeps the ones that are still draining, so the next pass sees
      // them leave and releases their snapshots then.
      state.liveContainers = containers.concat(draining)
    } else {
      containers = Array.from(only).filter((container) => container.isConnected && container.hasAttribute(DOM.STREAMING_ATTRIBUTE))
      for (const container of containers) if (!state.liveContainers.includes(container)) state.liveContainers.push(container)
    }
    if (containers.length === 0) return
    const createdRuns = []
    for (const container of containers) {
      const batchStart = createdRuns.length
      const previous = state.textSnapshots.get(container)
      const beforeLength = previous === undefined ? 0 : previous.length
      // The common batch — a stream appending to its last text node — reuses the
      // index; anything else rebuilds it, which is the only walk over the
      // container's text nodes a structural change pays for.
      const appended = appendRevealSnapshot(previous, changes === undefined ? undefined : changes.get(container))
      const snapshot = appended ?? readContainerEntries(state, container)
      const entries = snapshot.entries
      const length = snapshot.length
      state.textSnapshots.set(container, snapshot)

      // Only a container the engine met before the answer started arriving is
      // history: the baseline taken at install, at a session switch and at the
      // engine's first pass. A streaming container is arriving now however much
      // text it already carries — a table or a code fence is mounted whole — and
      // a length test here read that mount as a restored transcript and dropped
      // the fade for the first few hundred characters of it.
      if (previous === undefined && state.historyContainers.has(container)) continue

      // On an append the whole old text is the common prefix, so no comparison
      // runs at all; a rewrite is read off the nodes, where a node that kept its
      // place and its text carries unchanged characters.
      const isAppend = appended !== null
      // Unless the nodes were cut differently. Colouring a code block turns its one
      // text node into thousands; a re-wrapped line turns several into one. Node by
      // node nothing matches from the first pair, so read that way the colouring of
      // a streamed block was a rewrite of the whole block: every run it held was
      // dropped — measured just before and after, 4447 characters fading and 2653
      // queued became 4 and 91, the rest arriving at full strength. The text itself
      // barely moved, so the prefix and suffix are found in the text instead.
      const recut = !isAppend && previous !== undefined && Math.abs(previous.entries.length - entries.length) > CHAT_REVEAL_RECUT_NODES
      // Compare the joined text on every non-append, not only on a large recut: a paragraph
      // split by inline code or bold adds just a few nodes, and if the trailing node also
      // grew new text, entry-wise prefix/suffix miss the shared tail and collapse to 0,
      // dropping every queued run inside the middle so a whole backlog flashes solid.
      const __prevText = isAppend || previous === undefined ? '' : revealSnapshotText(previous)
      const __nextText = isAppend || previous === undefined ? '' : revealSnapshotText(snapshot)
      const prefix = isAppend ? beforeLength : (previous === undefined ? 0 : commonHead(__prevText, __nextText))
      const suffix = isAppend || previous === undefined || recut ? 0 : Math.min(commonTail(__prevText, __nextText), Math.max(0, beforeLength - prefix), Math.max(0, length - prefix))
      const stableFrom = beforeLength - suffix
      const shift = length - beforeLength
      if (!isAppend && previous !== undefined) {
        let kept = 0
        for (let index = 0; index < state.liveRuns.length; index += 1) {
          const run = state.liveRuns[index]
          if (run === undefined) continue
          if (run.container !== container || run.start + run.length <= prefix) {
            state.liveRuns[kept] = run
            kept += 1
            continue
          }
          if (run.start >= stableFrom) {
            // Stable suffix segments move together and keep their age.
            state.liveRuns[kept] = shift === 0 ? run : { ...run, start: run.start + shift }
            kept += 1
          }
        }
        state.liveRuns.length = kept
        // A queued character is waiting for a turn in text that just moved under
        // it, so its place is shifted the same way; one whose own text was
        // rewritten is dropped, exactly as its live counterpart is.
        let queued = 0
        for (let index = 0; index < state.pendingRuns.length; index += 1) {
          const run = state.pendingRuns[index]
          if (run === undefined) continue
          if (run.container !== container || run.start + run.length <= prefix) {
            state.pendingRuns[queued] = run
            queued += 1
            continue
          }
          if (run.start >= stableFrom) {
            state.pendingRuns[queued] = shift === 0 ? run : { ...run, start: run.start + shift }
            queued += 1
          }
        }
        state.pendingRuns.length = queued
      }
      // The reader just folded something: this change came from that reflow,
      // not from the model emitting characters.
      const quietUntil = state.foldQuietUntil.get(container)
      if (quietUntil !== undefined && now <= quietUntil) continue

      const oldMiddleLength = beforeLength - prefix - suffix
      const newMiddleLength = length - prefix - suffix
      if (newMiddleLength === 0) continue
      // A batch larger than the queue's ceiling is not dropped: it is cut to what
      // the queue can hold. Dropping it whole is what made an answer that arrives
      // in large pieces — a summarisation, a restored block — show no fade at all,
      // while the same characters arriving a few at a time faded normally.
      const available = Math.max(0, CHAT_REVEAL_ACTIVE_LIMIT - state.liveRuns.length - state.pendingRuns.length)
      /**
       * This rewrite is too large to align character by character, so only the
       * text it added at the end is faded.
       *
       * Skipping the batch instead is what made a streaming fenced block flash:
       * the markdown layer re-renders the code and the text it gained appears at
       * full strength, then the next chunk fades a little and the one after that
       * does not, so the block flickers between solid and faint. A re-render that
       * grew by a few characters is an append as far as a reader is concerned, and
       * the tail it grew by is cheap to fade whether or not the alignment is
       * affordable.
       */
      let tailOnly = false
      if (oldMiddleLength > 0 && oldMiddleLength * newMiddleLength > CHAT_REVEAL_REWRITE_DIFF_BUDGET) {
        tailOnly = true
      }
      let oldMiddle = ''
      let newMiddle = ''
      if (!tailOnly) {
        oldMiddle = oldMiddleLength === 0 || previous === undefined ? '' : revealTextSlice(previous.entries, prefix, stableFrom)
        newMiddle = revealTextSlice(entries, prefix, length - suffix)
      }

      // Whether each new character matches one in the old text. With an empty old
      // middle every character is new and no alignment is needed.
      const matched = new Uint8Array(newMiddle.length)
      if (oldMiddle.length > 0) {
        const columns = newMiddle.length + 1
        const lengths = new Uint16Array((oldMiddle.length + 1) * columns)
        for (let row = oldMiddle.length - 1; row >= 0; row -= 1) {
          for (let column = newMiddle.length - 1; column >= 0; column -= 1) {
            const same = oldMiddle.charCodeAt(row) === newMiddle.charCodeAt(column)
            lengths[row * columns + column] = same
              ? (lengths[(row + 1) * columns + column + 1] ?? 0) + 1
              : Math.max(lengths[(row + 1) * columns + column] ?? 0, lengths[row * columns + column + 1] ?? 0)
          }
        }
        let matchedCount = 0
        let row = 0
        let column = 0
        while (row < oldMiddle.length && column < newMiddle.length) {
          if (oldMiddle.charCodeAt(row) === newMiddle.charCodeAt(column)) {
            matched[column] = 1
            matchedCount += 1
            row += 1
            column += 1
            continue
          }
          const skipOld = lengths[(row + 1) * columns + column] ?? 0
          const skipNew = lengths[row * columns + column + 1] ?? 0
          if (skipOld >= skipNew) row += 1
          else column += 1
        }
        // Never leave one half of a surrogate pair matched while the other fades.
        for (let at = 0; at + 1 < newMiddle.length; at += 1) {
          if (!isHighSurrogate(newMiddle.charCodeAt(at)) || !isLowSurrogate(newMiddle.charCodeAt(at + 1))) continue
          if (matched[at] !== matched[at + 1]) {
            matchedCount -= matched[at] + matched[at + 1]
            matched[at] = 0
            matched[at + 1] = 0
          }
          at += 1
        }
        // The alignment found almost nothing in common: this is a re-render, not
        // an append, and fading the whole middle would re-fade text that is
        // already on the screen. The tail it grew by is still new text.
        if (matchedCount === 0 || newMiddle.length - matchedCount > CHAT_REVEAL_LOCAL_REWRITE_LIMIT) tailOnly = true
      }

      // The unmatched new characters are the batch; consecutive ones merge into
      // one stretch. A rewrite too large to align fades the tail it grew by.
      const addedRanges = []
      if (tailOnly) {
        const grown = length - beforeLength
        if (grown <= 0) continue
        addedRanges.push({ start: length - grown, end: length })
      } else {
        let rangeStart = -1
        for (let index = 0; index < newMiddle.length; index += 1) {
          if (matched[index] === 1) {
            if (rangeStart >= 0) addedRanges.push({ start: rangeStart + prefix, end: index + prefix })
            rangeStart = -1
            continue
          }
          if (rangeStart < 0) rangeStart = index
        }
        if (rangeStart >= 0) addedRanges.push({ start: rangeStart + prefix, end: newMiddle.length + prefix })
      }
      if (addedRanges.length === 0) continue
      // A batch the queue cannot hold whole is cut to what it can hold, not
      // dropped: the characters past the cut are shown solid, which is a seam in
      // one answer, where dropping the batch was no fade at all.
      const room = Math.min(CHAT_REVEAL_BURST_LIMIT, available)
      if (room <= 0) continue
      let addedLength = 0
      for (let index = 0; index < addedRanges.length; index += 1) {
        const range = addedRanges[index]
        if (range === undefined) continue
        const length = range.end - range.start
        if (addedLength + length <= room) {
          addedLength += length
          continue
        }
        if (addedLength < room) {
          range.end = range.start + (room - addedLength)
          addedLength = room
        }
        addedRanges.length = index + 1
        break
      }

      for (const range of addedRanges) {
        for (let index = revealEntryAt(entries, range.start); index < entries.length; index += 1) {
          const entry = entries[index]
          if (entry === undefined || entry.start >= range.end) break
          const begin = Math.max(range.start, entry.start)
          const end = Math.min(range.end, entry.start + entry.node.data.length)
          // One run per character. That is what makes the fade read as written:
          // a run is taken off the queue as a unit, so a run that held a whole
          // stretch would light that stretch at once — and a streamed paragraph is
          // one growing text node, so "one run per node" made every paragraph
          // arrive in a few pieces. Measured: a paragraph streamed three characters
          // a frame showed three to five at once instead of one.
          //
          // The text node and the character's offset inside it are known right
          // here, so they go with the run. The covering that has to be drawn before
          // the browser paints this batch then needs no lookup at all: it turns each
          // new run into its range directly, instead of walking both lists again to
          // find where the new characters sit.
          let offset = begin
          for (const character of entry.node.data.slice(begin - entry.start, end - entry.start)) {
            if (character.trim().length === 0) {
              offset += character.length
              continue
            }
            const run = {
              container,
              start: offset,
              length: character.length,
              bornAt: 0,
              node: entry.node,
              nodeStart: offset - entry.start,
              nodeEnd: offset - entry.start + character.length,
            }
            state.pendingRuns.push(run)
            createdRuns.push(run)
            offset += character.length
          }
        }
      }
    }
    // Nothing is written for a character here. A queued character is drawn
    // `transparent` by the pending rule, which reads no colour, so the container's
    // own mark is enough to hide it — measured in Chromium, a highlight registered
    // against an ancestor paints the text inside its descendant spans. Publishing a
    // colour per element at this point is what a code block pays for its arrival:
    // 960 spans, two attribute writes each, 19ms of the frame the block appeared in.
    // The colour is published by the painter when the character's turn comes, one
    // span at a time, where the same work is spread over the whole fade.
    //
    // What the queued characters do need is the mark itself, once, on the container:
    // the pending rule is scoped to it and reads no colour. One attribute write per
    // container instead of two per span.
    if (createdRuns.length > 0) {
      for (const container of containers) {
        if (state.markedContainers.has(container)) continue
        state.markedContainers.add(container)
        container.setAttribute(REVEAL_RUN_ATTR, '')
      }
      // Measure how fast this answer is arriving, so the reveal can follow it. The
      // first sample only anchors the window: an interval from page load would be
      // meaningless. Every later arrival slides the window and averages the pace.
      const arrivedAt = performance.now()
      // Characters, not runs: a run is a stretch of characters inside one text node.
      let deltaChars = 0
      for (const run of createdRuns) deltaChars += run.length
      noteRevealArrival(state, deltaChars, arrivedAt)
    }
    // Nothing is stamped here. A character joins the queue and the frame loop
    // takes it from the head when the queue has earned it — one place decides the
    // order, and that place is the queue itself (71-reveal.js). Stamping a start
    // time here meant several batches arriving inside one frame all read the same
    // clock and faded in parallel, and no rule applied to the stamp could put the
    // text back in order afterwards.
    if (createdRuns.length === 0) return
    // A new character has to be covered before the browser paints this batch: a frame
    // scheduled from here would land after that paint and leave one frame of
    // full-strength text, which the eye reads as a flash.
    //
    // Only the covering is drawn here, straight off the runs this scan just made —
    // each already carries its node and offsets. The frame that follows owns
    // everything else: it measures the interval it really waited, takes characters
    // off the queue, and redraws every step.
    //
    // It used to be a whole paint pass. Two full passes a frame — this one and the
    // frame's — walked a thousand-odd runs each and rebuilt every highlight twice,
    // which is where the five milliseconds a re-highlighted code block cost went.
    // And it must stay a covering and nothing more: a pass that stamped the frame
    // clock here made every real frame measure a few milliseconds, and cancelling
    // the pending frame first starved the loop outright — measured, a thousand
    // queued characters and not one revealed until the arrivals stopped.
    hooks.cover(createdRuns)
  }
}

/**
 * How many leading characters the batch left untouched.
 *
 * A node that kept its identity and its text carries its characters forward.
 * A node the host replaced carries them too when the text standing in its place
 * is the same text: a markdown table is re-rendered cell by cell on every chunk,
 * so every one of its text nodes is a new node on every batch, and reading that
 * as a rewrite of the whole table threw the entire table away from the fade on
 * the first chunk after it mounted. Identity is the cheap case; the text itself
 * is the answer.
 */
function commonPrefixOf(previous, entries) {
  const before = previous.entries
  const limit = Math.min(before.length, entries.length)
  let prefix = 0
  for (let index = 0; index < limit; index += 1) {
    const kept = before[index]
    const next = entries[index]
    if (kept === undefined || next === undefined) break
    if (kept.data === next.data) {
      prefix = next.start + next.data.length
      continue
    }
    // The first node whose text changed ends the prefix, however deep it sits.
    if (kept.node !== next.node) break
    return next.start + commonHead(kept.data, next.data)
  }
  return prefix
}

/** How many trailing characters the batch left untouched; the suffix never reaches into the prefix. */
function commonSuffixOf(previous, entries, prefix) {
  const before = previous.entries
  const last = entries[entries.length - 1]
  const overlap = Math.min(previous.length, entries.length === 0 ? 0 : last.start + last.data.length) - prefix
  let suffix = 0
  const limit = Math.min(before.length, entries.length)
  for (let back = 1; back <= limit; back += 1) {
    const kept = before[before.length - back]
    const next = entries[entries.length - back]
    if (kept === undefined || next === undefined) break
    const room = overlap - suffix
    if (room <= 0) break
    if (kept.data === next.data) {
      suffix += Math.min(next.data.length, room)
      continue
    }
    if (kept.node !== next.node) break
    suffix += Math.min(commonTail(kept.data, next.data), room)
    break
  }
  return suffix
}
