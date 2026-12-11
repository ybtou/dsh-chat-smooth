/**
 * The token reveal: new characters arrive faint and settle to their own colour.
 *
 * The reveal is a change of the text's own alpha, not a swap of colours.
 * `::highlight()` accepts no opacity, so the alpha rides on `color`, one rule per
 * step, written in the stylesheet. Eight steps across the fade already read as
 * continuous, and every step is another rule the page re-matches.
 *
 * The engine keeps its scope inside the streaming containers: the observer only
 * looks at what changes inside one, and a container that is not streaming is
 * never scanned.
 */
/** The fade's length; characters arrive many per second, so a fade as short as an entrance's reads as a swap. */
const CHAT_REVEAL_MS = motionMs('--dsh-claude-duration-stream-fade')
const CHAT_REVEAL_STEPS = 8
/**
 * How fast the queue is allowed to be worked off, in characters a second,
 * before pressure is added: `base + backlog^exponent * pressure`, capped.
 *
 * The three numbers are the reference stream renderer's curve. What they buy is
 * that the pace of the reveal is set by how much is waiting rather than by a
 * fixed stagger: a stream landing a few characters at a time is revealed at a
 * reader's pace, and a burst of hundreds is worked off faster — but never in
 * one frame, which is what reads as the text being dumped.
 */
const CHAT_REVEAL_BASE_CPS = 90
const CHAT_REVEAL_ACCEL_EXPONENT = 1.25
const CHAT_REVEAL_PRESSURE = 0.85
const CHAT_REVEAL_MAX_CPS = 600
/** The longest one slot of a batch waits behind the slot before it. */
const CHAT_REVEAL_GROUP_STAGGER_MAX_MS = 24
/** The shortest, so adjacent blocks are always separated by something the eye can follow. */
const CHAT_REVEAL_GROUP_STAGGER_MIN_MS = 1
/** The longest a whole batch may be spread over. */
const CHAT_REVEAL_BATCH_SPREAD_MAX_MS = 120
/**
 * How many distinct moments one batch is cut into.
 *
 * A stream appending to one text node is the common case, and it has to sweep
 * like a wider arrival does; a block mounted whole must not ask for one moment
 * per character. A fixed number of slots gives every batch the same readable
 * sweep, and bounds how many highlight ranges a frame can hold.
 */
const CHAT_REVEAL_SLOTS_MAX = 16
/** Folding rewrites a still-streaming container; skip it until the host's mutations settle. */
const CHAT_REVEAL_FOLD_QUIET_MS = 400
/** Oversized batches are shown without reveal. */
const CHAT_REVEAL_BURST_LIMIT = 10000
/** Bound all overlapping batches together, before allocating character segments. */
const CHAT_REVEAL_ACTIVE_LIMIT = 2048
/** A gap between frames longer than this means no frame was drawn in between. */
const CHAT_REVEAL_FRAME_GAP_MS = 40
const CHAT_REVEAL_NOMINAL_FRAME_MS = 16.7
/**
 * The largest slice of elapsed time one frame's fade clock may advance.
 *
 * The fade's age is measured on a clock this engine advances itself, not on
 * `performance.now()`: a long task, a GC pause or a heavy paint otherwise hands
 * the next frame a couple of hundred milliseconds at once, every queued
 * character jumps forward in age together, and the answer reads as if it had
 * been dumped. Thirty-two milliseconds is the same clamp the follow spring
 * applies, so text and scroll advance in the same units and a stall is repaid
 * over the frames that follow it instead of in one.
 */
const CHAT_REVEAL_MAX_FRAME_STEP_MS = 32
/**
 * A frame this long means the main thread was busy, not merely busy-ish: the
 * fade's own steps would sit for tens of milliseconds each.
 */
const CHAT_REVEAL_SLOW_FRAME_MS = 70
/** How many such frames in a row before the fade gives way. One heavy render is not a stall. */
const CHAT_REVEAL_SLOW_FRAME_RUN = 8
/** A gap this long is a hidden page (rAF stopped), not a busy main thread. */
const CHAT_REVEAL_HIDDEN_GAP_MS = 1000
/**
 * How long after giving way new characters are let through at full strength.
 * Short: while it stands, every arrival is shown solid, so a long window turns a
 * burst of slow frames into what reads as the answer being dumped.
 */
const CHAT_REVEAL_YIELD_MS = 1200
/** The most characters the rewritten middle may hold and still be diffed. */
const CHAT_REVEAL_REWRITE_DIFF_BUDGET = 4096
/** The most characters a diffed rewrite may add and still animate. */
const CHAT_REVEAL_LOCAL_REWRITE_LIMIT = 64

function createRevealState() {
  return {
    liveRuns: [],
    historyContainers: new WeakSet(),
    textSnapshots: new WeakMap(),
    foldQuietUntil: new WeakMap(),
    liveContainers: [],
    /**
     * The fade's own clock, advanced a bounded slice per painted frame. Every
     * arrival is stamped on it, so a frame that overruns its budget cannot hand
     * the next one a couple of hundred milliseconds of fade at once.
     */
    clock: 0,
    lastFrameAt: 0,
    slowFrames: 0,
    yieldUntil: 0,
    cancelPaintFrame: null,
    baselinePending: false,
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

/** Walk a container's text nodes once, which only a structural change pays for. */
function readContainerEntries(container) {
  const entries = []
  let length = 0
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT)
  let node = walker.nextNode()
  while (node !== null) {
    const textNode = node
    const data = textNode.data
    entries.push({ node: textNode, start: length, data })
    length += data.length
    node = walker.nextNode()
  }
  return { length, entries }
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
  previous.entries[index] = { node: tail.node, start: tail.start, data }
  return { length: tail.start + data.length, entries: previous.entries }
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
      state.textSnapshots = new WeakMap()
      state.foldQuietUntil = new WeakMap()
      state.liveContainers = []
      // The fade clock keeps running across a switch: it is a monotonic budget of
      // drawn time, and the deadlines written on it (the yield, a fold's quiet)
      // would land in the past if it were put back to zero.
      state.yieldUntil = 0
      state.lastFrameAt = 0
      state.slowFrames = 0
      for (const container of document.querySelectorAll(DOM.STREAMING)) state.historyContainers.add(container)
      hooks.paint(performance.now(), false)
    }
    let containers
    if (only === null) {
      containers = Array.from(document.querySelectorAll(DOM.STREAMING))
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
        if (state.liveRuns.some((run) => run.container === gone)) {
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
      }
      // The list keeps the ones that are still draining, so the next pass sees
      // them leave and releases their snapshots then.
      state.liveContainers = containers.concat(draining)
    } else {
      containers = Array.from(only).filter((container) => container.isConnected && container.matches(DOM.STREAMING))
      for (const container of containers) if (!state.liveContainers.includes(container)) state.liveContainers.push(container)
    }
    if (state.baselinePending) {
      for (const container of containers) state.historyContainers.add(container)
      state.baselinePending = false
    }
    if (containers.length === 0) return
    const yielding = now < state.yieldUntil
    const createdRuns = []
    for (const container of containers) {
      const batchStart = createdRuns.length
      const previous = state.textSnapshots.get(container)
      const beforeLength = previous === undefined ? 0 : previous.length
      // The common batch — a stream appending to its last text node — reuses the
      // index; anything else rebuilds it, which is the only walk over the
      // container's text nodes a structural change pays for.
      const appended = appendRevealSnapshot(previous, changes === undefined ? undefined : changes.get(container))
      const snapshot = appended ?? readContainerEntries(container)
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
      const prefix = isAppend ? beforeLength : (previous === undefined ? 0 : commonPrefixOf(previous, entries))
      const suffix = isAppend ? 0 : (previous === undefined ? 0 : commonSuffixOf(previous, entries, prefix))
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
            state.liveRuns[kept] = { ...run, start: run.start + shift }
            kept += 1
          }
        }
        state.liveRuns.length = kept
      }
      if (yielding) continue
      // The reader just folded something: this change came from that reflow,
      // not from the model emitting characters.
      const quietUntil = state.foldQuietUntil.get(container)
      if (quietUntil !== undefined && now <= quietUntil) continue

      const oldMiddleLength = beforeLength - prefix - suffix
      const newMiddleLength = length - prefix - suffix
      if (newMiddleLength === 0) continue
      const available = Math.max(0, CHAT_REVEAL_ACTIVE_LIMIT - state.liveRuns.length)
      if (oldMiddleLength === 0 && newMiddleLength > Math.min(CHAT_REVEAL_BURST_LIMIT, available)) continue
      if (oldMiddleLength > 0 && oldMiddleLength * newMiddleLength > CHAT_REVEAL_REWRITE_DIFF_BUDGET) continue
      const oldMiddle = oldMiddleLength === 0 || previous === undefined ? '' : revealTextSlice(previous.entries, prefix, stableFrom)
      const newMiddle = revealTextSlice(entries, prefix, length - suffix)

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
        if (matchedCount === 0 || newMiddle.length - matchedCount > CHAT_REVEAL_LOCAL_REWRITE_LIMIT) continue
      }

      // The unmatched new characters are the batch; consecutive ones merge into
      // one stretch.
      const addedRanges = []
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
      if (addedRanges.length === 0) continue
      // Too many characters at once do not fade: thousands together read as a
      // blur, and the segment count is the character count in every frame.
      let addedLength = 0
      for (const range of addedRanges) addedLength += range.end - range.start
      if (addedLength > Math.min(CHAT_REVEAL_BURST_LIMIT, available)) continue

      const touchedElements = new Set()
      for (const range of addedRanges) {
        for (let index = revealEntryAt(entries, range.start); index < entries.length; index += 1) {
          const entry = entries[index]
          if (entry === undefined || entry.start >= range.end) break
          const begin = Math.max(range.start, entry.start)
          const end = Math.min(range.end, entry.start + entry.node.data.length)
          const element = entry.node.parentElement
          let offset = begin
          for (const character of entry.node.data.slice(begin - entry.start, end - entry.start)) {
            if (character.trim().length === 0) {
              offset += character.length
              continue
            }
            if (element !== null && !touchedElements.has(element)) {
              touchedElements.add(element)
              hooks.publishRunColor(element)
            }
            const run = { container, start: offset, length: character.length, bornAt: now, colorElement: element }
            state.liveRuns.push(run)
            createdRuns.push(run)
            offset += character.length
          }
        }
      }
      // The pace is set by everything still waiting, not by this batch alone. A
      // fast stream delivers many small batches, and each one measured on its own
      // reads as "a few characters" and gets the base rate.
      //
      // What bounds the spread is not the rate but the wait: a character waiting
      // for its turn is already laid out by the host, so a queue longer than a
      // moment is a region the reader watches arrive late. The whole spread of a
      // batch is capped at half a fade, and nothing queues behind an earlier
      // batch at all.
      const batchChars = createdRuns.length - batchStart
      const waiting = Math.max(1, state.liveRuns.length)
      const revealCps = Math.min(
        CHAT_REVEAL_MAX_CPS,
        CHAT_REVEAL_BASE_CPS + Math.pow(waiting, CHAT_REVEAL_ACCEL_EXPONENT) * CHAT_REVEAL_PRESSURE,
      )
      const batchMs = revealCps <= 0 ? 0 : ((batchChars / revealCps) * 1000)
      const spreadMs = Math.min(batchMs, CHAT_REVEAL_BATCH_SPREAD_MAX_MS)
      // The batch is cut into a fixed number of slots by where its characters
      // stand in it, not by which text node they came from. Per node, a single
      // node — the common case of a stream appending to one text node — had one
      // slot and so lit as one block after a few characters had arrived on their
      // own. Per character, a block mounted whole asks for hundreds of steps and
      // the spread collapses. Slots give every batch the same readable sweep at a
      // bounded cost.
      const slots = Math.min(batchChars, CHAT_REVEAL_SLOTS_MAX)
      const step = slots <= 1
        ? 0
        : Math.min(
          CHAT_REVEAL_GROUP_STAGGER_MAX_MS,
          Math.max(CHAT_REVEAL_GROUP_STAGGER_MIN_MS, spreadMs / (slots - 1)),
        )
      // Every batch starts on the clock as it stands: a character never waits
      // behind a batch that arrived before it.
      for (let rank = 0; rank < batchChars; rank += 1) {
        const run = createdRuns[batchStart + rank]
        if (run === undefined) continue
        run.bornAt = now + Math.floor((rank * slots) / batchChars) * step
      }
    }
    if (createdRuns.length === 0) return
    // A new character has to carry the faintest step within the same frame: a
    // scheduled frame would leave one frame of full-strength text, which the eye
    // reads as a flash.
    if (state.cancelPaintFrame !== null) {
      state.cancelPaintFrame()
      state.cancelPaintFrame = null
    }
    hooks.paint(performance.now(), false)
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
