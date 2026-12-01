import { CHAT_RUNNING_SELECTOR, CONVERSATION_SCROLL_SELECTOR, DISCLOSURE_HEADER_SELECTOR, DISCLOSURE_ROW_SELECTOR, EXPANDED_ATTRIBUTE, FOLLOWING_TAIL_SELECTOR, PROCESS_BODY_SELECTOR, PROCESS_EXPANDED_MODE_ATTRIBUTE, SHIMMER_SELECTOR, STREAMING_SELECTOR, THINK_ROW_SELECTOR } from '@dsh-chat-smooth/contracts/dom'
import { observeMarker, observeMatches, observeSize } from '@dsh-chat-smooth/engine/bus'
import { conversationColumn } from '@dsh-chat-smooth/engine/chat-dom'
import { readerScrollPosition, readerScrollRevision, writeScroll } from '@dsh-chat-smooth/engine/scroll-owner'
import { FOLLOW_HOLD_ATTR } from '../../constants'
import { motionReduced } from '../../core/prefs'
import { motionEase, motionEaseAt, motionMs } from '../../shared/motion'

/** Content is streaming: the host writes both marks, and only then is there a follow to lose. */
const FOLLOW_RUNNING_SELECTOR = STREAMING_SELECTOR + ', ' + SHIMMER_SELECTOR

/**
 * The curve the slide travels on: its own reading of the distance left has to
 * be the same curve. A curve that starts gently and lands gently, so a burst
 * does not begin with a step: the token set carries both, and this is the one
 * knob the reading of the motion hangs on.
 */
const GLIDE_EASE_TOKEN = '--dsh-claude-ease-roll'
/** The longest a slide may run: the token the motion is defined against. */
const GLIDE_LONGEST_MS = motionMs('--dsh-claude-duration-slide')
/** How much of a new arrival gap the smoothing takes: a faster arrival bounds the slide at once. */
const GLIDE_GAP_SHARE = 0.4
/** The shortest slide: less than a few frames reads as the write itself. */
const GLIDE_MIN_MS = 90
/** The longest: a slide still running when the next piece lands carries its distance into the next. */
const GLIDE_MAX_MS = 320
/** The fastest the column travels, in pixels a millisecond: past this one frame jumps the eye. */
const GLIDE_PACE_CEILING_PX_PER_MS = 0.5
/** The most the column is ever drawn below its place; the rest of a wider burst lands with the host's own write. */
const GLIDE_MAX_CARRY_PX = 320
/**
 * The widest position write a slide answers. A wider write belongs to a mount,
 * not to the answer: opening a session lays a whole transcript out at once and
 * writes the end in one step, a panel opening rewraps it, a restored position
 * lands in one step. Sliding such a write drags the column hundreds of pixels
 * for a growth that never happened, and the clamp then turns a three-thousand
 * pixel restore into a 320px lurch that has to be paid back on screen.
 */
const GLIDE_MAX_WRITE_PX = GLIDE_MAX_CARRY_PX
/**
 * How long a write still counts as the answer's own after its streaming mark
 * goes. The host settles a finished table two seconds past the last burst with
 * one shrink; a slide that stood down at the mark dropped that write to a jump.
 */
const GLIDE_SETTLE_MS = 2500

// ---------- the stream slide (D95) ----------
//
// While work is streaming and the reader is at the end, the host follows by
// writing the end outright the moment content grows, so the text above the
// last line would be pushed up in one frame on every burst. The host's write
// stands; in the same frame, before it paints, the column is put back down by
// the growth and slid to rest on the compositor. No position is written and
// no layout is asked for: the host's follow stays on through the stream.

/** The slide as the guard asks for it; every variable of the slide stays in this file's closure. */
export interface StreamSlide {
  /** Bring the size subscription onto the current column. */
  sync(): void
  /** End the running slide where it is, before its offset outlives the state it was measured in. */
  stop(): void
  /** Keep or drop the door's hold mark for the height change now in flight. */
  holdCheck(): void
  release(): void
}

/**
 * Build the stream slide: the size subscription it reads growth from, the
 * animations it starts and ends, and the hold mark a door keeps on the column
 * while it rolls.
 *
 * @param options.foldBusy - whether a fold glide is animating a height right now.
 * @param options.submissionHeld - whether the reader's own message is still
 *     taking its place (see the composer's slide stand-down).
 * @param options.readerAway - whether the reader is holding the conversation
 *     right now; the guard asks the same question, so the answer is handed in.
 */
export function createStreamSlide(options: { foldBusy: () => boolean, submissionHeld: () => boolean, readerAway: () => boolean }): StreamSlide {
  const { foldBusy, submissionHeld, readerAway } = options
  /** The flow column the slide reads growth from. */
  let column: HTMLElement | null = null
  /** Stops the size subscription on `column`. */
  let stopSize: (() => void) | null = null
  /** The scroller position after the previous resize batch; null until the first report. */
  let lastScrollTop: number | null = null
  /** The held position's revision at that batch: new travel alone may use the owner's absolute position. */
  let lastReaderRevision = 0
  /** The slide running now: the column's, the counter-slides on stuck chrome, the distance they started from, and their duration. */
  let glide: { column: Animation, counters: Animation[], from: number, duration: number, madeAt: number } | null = null
  /** The column the hold mark (FOLLOW_HOLD_ATTR) is on, or null while no door holds it. */
  let heldColumn: HTMLElement | null = null
  /** When the streaming mark last went, -Infinity while it stands: the settle window's clock. */
  let streamEndedAt = Number.NEGATIVE_INFINITY
  /**
   * Whether this column's position has not been taken yet: a column that
   * replaced another one lays its whole transcript out at once, and the write
   * that follows is the host's own baseline for it rather than a growth.
   */
  let resyncPending = false
  /** When the last growth arrived, and the smoothed gap before it: the pulse a slide is timed to. */
  let grewAt = 0
  let grewEvery = 0
  /**
   * The column drawn at its slide's starting offset before that slide exists.
   * An animation made in a frame is not sampled in it: the host's write would
   * paint in that frame and the offset would arrive one frame later, which is
   * the write itself visible as a step. The offset is written inline for that
   * one frame; the animation overrides it from the next frame on, and every
   * path that ends a slide takes it off.
   */
  let inlineOffset: HTMLElement | null = null

  /**
   * The live turn's own row and thinking rows, kept current by the bus (D40):
   * the stream slide counter-slides both the bottom waiting row and any top-stuck
   * expanded thinking header so neither jumps while the column glides (D95).
   */
  const runningRows = observeMatches<HTMLElement>(CHAT_RUNNING_SELECTOR)
  const thinkRows = observeMatches<HTMLElement>(THINK_ROW_SELECTOR)
  /**
   * Whether content is arriving right now: the mark the host writes while it
   * streams. It rides the newest block — the answer the flow is writing — so
   * the query starts from the end of the column; a mark standing anywhere else
   * is read off the bus's registry, which hears the attribute arrive, so the
   * transcript is never walked for it.
   */
  const runningMarks = observeMarker<HTMLElement>(FOLLOW_RUNNING_SELECTOR, onMarksChange)
  const streaming = () => {
    const flow = conversationColumn()
    if (flow === null) return false
    let block = flow.lastElementChild
    for (let at = 0; at < 3 && block !== null; at += 1, block = block.previousElementSibling) {
      if (block.querySelector(FOLLOW_RUNNING_SELECTOR) !== null) return true
    }
    return runningMarks.all().some((mark) => flow.contains(mark))
  }

  /**
   * The mark going is the answer's own layout settling: open the window in
   * which a write is still slid instead of dropped on the frame it lands.
   */
  function onMarksChange() {
    streamEndedAt = streaming() ? Number.NEGATIVE_INFINITY : performance.now()
  }

  /** Whether this growth is slid: the streaming mark is the gate. */
  const slideWanted = (flow: HTMLElement) => {
    // The reader's animation choice means "no animation": nothing to slide.
    if (motionReduced()) return false
    // The reader's own message is taking its place: the host's jump to it
    // stands, and an entrance measured against the row's own box — the flight's
    // landing — would be moved by a slide's offset.
    if (submissionHeld()) return false
    // A write arriving while the slide still runs belongs to the same follow,
    // even when the mark has just gone: the host's last write of a stream is
    // the one that shrinks the column, and standing down there drops the offset
    // it still carries in a single frame.
    // A write arriving just after the mark goes is still the answer's own: the
    // host settles the finished table with one shrink, and standing down there
    // lands that shrink in a single frame.
    if (!streaming() && glide === null && performance.now() - streamEndedAt > GLIDE_SETTLE_MS) return false
    if (readerAway()) return false
    if (foldBusy()) return false
    // The host's own mark that it follows the end, an attribute read: without
    // it this frame's growth was not pinned, and sliding would move content
    // that never went up.
    return flow.closest(FOLLOWING_TAIL_SELECTOR) !== null
  }

  /** End the running slide where it is: the column and its counter-slid elements land at rest together. */
  const clearInlineOffset = () => {
    if (inlineOffset === null) return
    inlineOffset.style.removeProperty('transform')
    inlineOffset = null
  }

  const stopSlide = () => {
    clearInlineOffset()
    if (glide === null) return
    glide.column.cancel()
    for (const counter of glide.counters) counter.cancel()
    glide = null
  }

  /**
   * The distance the running slide still carries, off the wall clock and its
   * curve: no style is read.
   *
   * The animation's own clock is not asked. A page that is not being painted —
   * another window in front, a session opened in the background — holds its
   * animations: one made just before the page went away keeps `startTime`
   * null, or keeps a start time the document's timeline no longer advances
   * past. Read from that clock the slide has not begun, so it hands back its
   * whole distance on every growth and the column restarts from the far end
   * each frame: the transcript shakes in place until the stream ends. Time
   * passing is what a held animation does not report and the wall clock does.
   */
  const slideCarried = () => {
    if (glide === null) return 0
    const linear = (performance.now() - glide.madeAt) / glide.duration
    if (!(linear > 0)) return glide.from
    if (linear >= 1) return 0
    // The curve the animation paints with, not the linear share of its
    // duration: with the two mixed up, every restart re-inflates the distance
    // the frame before it had already travelled.
    return glide.from * (1 - motionEaseAt(GLIDE_EASE_TOKEN, linear))
  }

  /**
   * How long this slide may run (D95). An eye reads a slide's speed, not its
   * duration, and the speed that reads as stillness is the speed the answer
   * arrives at: text trickles in a few pixels a write, a table lands a row at a
   * time. A fixed pace therefore races the trickle — motion in bursts, each one
   * a step — and bursts through the row, thirty pixels in a frame at 172px. The
   * pace is read from the writes themselves, distance over the time since the
   * previous one, so the column keeps up with the answer instead of outrunning
   * it, within the bounds that keep a piece too small to time from reading as a
   * cut and a burst from keeping the tail off its place.
   */
  const slideDuration = (distance: number) => {
    const byGap = grewEvery === 0 ? GLIDE_LONGEST_MS : grewEvery
    const byPace = Math.abs(distance) / GLIDE_PACE_CEILING_PX_PER_MS
    return Math.max(GLIDE_MIN_MS, Math.min(GLIDE_MAX_MS, Math.max(byGap, byPace)))
  }

  /** Expanded thinking headers currently stuck against the outer scroller's top edge (D95). */
  const stuckThinkHeaders = (flow: HTMLElement, scroller: Element | null): HTMLElement[] => {
    if (scroller === null) return []
    const found: HTMLElement[] = []
    let scrollerTop: number | null = null
    const all = thinkRows.all()
    for (let i = all.length - 1; i >= 0; i -= 1) {
      const think = all[i]
      if (!think.hasAttribute(EXPANDED_ATTRIBUTE) || !flow.contains(think)) continue
      // Inside a capped process body, the whole body glides as one box with the column.
      const processBody = think.closest(PROCESS_BODY_SELECTOR)
      if (processBody !== null && processBody.closest(`[${PROCESS_EXPANDED_MODE_ATTRIBUTE}]`) === null) continue
      const header = think.querySelector<HTMLElement>(DISCLOSURE_HEADER_SELECTOR)
        ?? think.querySelector<HTMLElement>(DISCLOSURE_ROW_SELECTOR)
      if (header === null || getComputedStyle(header).position !== 'sticky') continue
      if (scrollerTop === null) scrollerTop = scroller.getBoundingClientRect().top
      const rowRect = think.getBoundingClientRect()
      const headerRect = header.getBoundingClientRect()
      if (rowRect.top < scrollerTop - 0.5
        && rowRect.bottom > scrollerTop + headerRect.height + 0.5
        && Math.abs(headerRect.top - scrollerTop) <= 2) {
        found.push(header)
      }
    }
    return found
  }

  /**
   * Put the column back down by this write and slide it to rest.
   *
   * The offset is the host's own position write, whichever way it went: a
   * growth pushed the text up, a shrink let it down, and either is taken out
   * before the rest is slid, so the content under the reader never moves faster
   * than the slide and never in a step. One replace-mode animation at a time: an
   * additive one stays off the compositor (D95). Its distance is what is still
   * carried plus this write, so a piece arriving mid-flight continues from where
   * the column stands, up to the longest stretch a slide carries; a write that
   * empties that distance lands where the host put it. The live turn's row is
   * pinned to the scroller's bottom (chat-wait.css) and would ride the column's
   * offset, so it gets the same slide reversed, started in the same frame: the
   * two cancel and it stands.
   */
  const startSlide = (flow: HTMLElement, scroller: Element | null, wrote: number) => {
    const from = Math.max(-GLIDE_MAX_CARRY_PX, Math.min(GLIDE_MAX_CARRY_PX, slideCarried() + wrote))
    stopSlide()
    // Nothing left to pay back: the write stands as the host made it.
    if (Math.abs(from) <= 0.5) return
    const countersToAnimate: HTMLElement[] = []
    const pinned = runningRows.all().find((row) => flow.contains(row)) ?? null
    if (pinned !== null) countersToAnimate.push(pinned)
    for (const header of stuckThinkHeaders(flow, scroller)) countersToAnimate.push(header)
    const duration = slideDuration(from)
    const timing = { duration, easing: motionEase(GLIDE_EASE_TOKEN) }
    // This frame's paint: the offset the write just took away, put back before
    // the animation exists (see inlineOffset).
    clearInlineOffset()
    flow.style.transform = `translateY(${from}px)`
    inlineOffset = flow
    const columnSlide = flow.animate([{ transform: `translateY(${from}px)` }, { transform: 'translateY(0px)' }], timing)
    const counterFrames = [{ transform: `translateY(${-from}px)` }, { transform: 'translateY(0px)' }]
    const counters = countersToAnimate.map((element) => element.animate(counterFrames, timing))
    const running = { column: columnSlide, counters, from, duration, madeAt: performance.now() }
    columnSlide.onfinish = () => {
      if (glide !== running) return
      glide = null
      clearInlineOffset()
      // A finished animation keeps its last keyframe while it is only filled:
      // that fill outranks an inline transform, so the next slide's first frame
      // would paint the host's write instead of its own offset.
      columnSlide.cancel()
    }
    glide = running
  }

  /** Take the hold mark off the column carrying it. */
  const releaseHold = () => {
    if (heldColumn === null) return
    heldColumn.removeAttribute(FOLLOW_HOLD_ATTR)
    heldColumn = null
  }

  /**
   * Put the hold mark on the column while a door rolls. A door's height change
   * reads to the host as a reader who left the tail, so the host takes
   * data-chat-following-tail away; the waiting line's pin waits for that
   * attribute (features/chat-wait/chat-wait.css), and this mark keeps the pin
   * standing until the fold hands the follow back (holdCheck).
   */
  const markHold = (flow: HTMLElement) => {
    if (heldColumn === flow) return
    releaseHold()
    flow.setAttribute(FOLLOW_HOLD_ATTR, '')
    heldColumn = flow
  }

  /**
   * Watch the flow column the slide reads growth from; a session switch
   * replaces it.
   *
   * The size subscription is made anew for every column, after the host's.
   * Resize observer callbacks run in the order the observers were made, and
   * the host makes the one it pins the end from when it mounts the column
   * (ChatViewport.attach). Subscribed `afterHost` once the column is there
   * (D40), this one runs after the pin in the same frame and puts the column
   * back down before it paints; one made at install would run first, and every
   * pin would paint.
   *
   * The column's height is not read here: this runs in the batch's own
   * callback, when the host has just mounted the whole tree, and an
   * `offsetHeight` read forces that dirty tree to lay out again. The
   * subscription's first report takes the position this column starts from.
   */
  const sync = () => {
    // The column is kept by packages/engine/src/chat-dom.ts: asking the document
    // for it on every frame of a stream forced a style pass over the whole page
    // (D9).
    const flow = conversationColumn()
    if (flow === column) return
    if (stopSize !== null) stopSize()
    stopSize = null
    stopSlide()
    resyncPending = column !== null && flow !== null
    column = flow
    lastScrollTop = null
    lastReaderRevision = 0
    if (flow === null) return
    stopSize = observeSize(flow, onResize, { afterHost: true })
  }

  /**
   * Keep the door's hold mark on the column while a door rolls: the door takes
   * the host's follow away until the fold hands it back (chat-fold/glide/wait.ts),
   * and the tail is still followed, so the pin's mark stands through the door.
   */
  const holdCheck = () => {
    if (foldBusy() && !readerAway()) {
      sync()
      if (column !== null) markHold(column)
      return
    }
    releaseHold()
  }

  /**
   * Put this frame's growth back under a reader who holds the conversation.
   *
   * The host's own follow pins the end on every growth while its mark stands,
   * and a finger pressed on the screen sends no scroll of its own: nothing puts
   * the host into its sampling window, so nothing stands its pin down, and the
   * position the reader held moves one growth per burst. The slide is refused
   * while the reader holds, so this is the one writer left for it. A position
   * away from the end is the reader's own and stays where the reader put it.
   */
  const holdGrowth = (flow: HTMLElement, previousScrollTop: number | null, readerMoved: boolean) => {
    const scroller = flow.closest(CONVERSATION_SCROLL_SELECTOR)
    if (scroller === null || flow.closest(FOLLOWING_TAIL_SELECTOR) === null) return
    if (scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop > 0.5) return
    if (foldBusy()) return
    // New travel since the previous growth belongs to the reader and is kept.
    // Otherwise restore the position the previous growth actually ended at:
    // an older absolute record could belong to another layout epoch.
    const position = readerMoved ? readerScrollPosition(scroller) : previousScrollTop
    if (position === null) return
    writeScroll(scroller, position, 'reader')
  }

  /**
   * A resize is the moment the host has just written the position that follows
   * its growth: take that write and slide it, or give it back to a reader
   * holding the conversation.
   *
   * The write is what the slide answers, not the column's own height: a sibling
   * row changing above or below moves the host's pin by an amount the column's
   * box never shows, and a table settling its rows changes the box while the pin
   * stands still. Both signs of a write are slid, so a shrink shortens what the
   * slide still carries instead of dropping it to nothing in one frame.
   */
  const onResize = () => {
    const flow = column
    const scroller = flow?.closest(CONVERSATION_SCROLL_SELECTOR) ?? null
    const scrollTop = scroller?.scrollTop ?? null
    const previousScrollTop = lastScrollTop
    const revision = scroller === null ? 0 : readerScrollRevision(scroller)
    const readerMoved = revision !== lastReaderRevision
    // Sibling rows can change the pin by less or more than the column grew.
    // Compensate the host's actual position write, not only the column's delta.
    const moved = lastScrollTop === null || scrollTop === null ? 0 : scrollTop - lastScrollTop
    lastScrollTop = scrollTop
    lastReaderRevision = revision
    holdCheck()
    if (flow === null || scroller === null) return
    // A column that has just taken another's place writes its position in the
    // same burst that mounts it: that write answers no growth of an answer, so
    // it is taken as this column's baseline and stands.
    const baseline = resyncPending
    if (baseline && moved !== 0) resyncPending = false
    if (readerAway()) {
      holdGrowth(flow, previousScrollTop, readerMoved)
      lastScrollTop = scroller.scrollTop
      lastReaderRevision = readerScrollRevision(scroller)
      return
    }
    // The reader's own travel is the reader's: a slide would answer it as if the
    // host had pinned this growth, and land the content away from the finger.
    if (readerMoved) return
    if (moved === 0) return
    if (baseline) return
    // A write wider than any slide carries is a reposition, not a growth: it
    // stands, and the slide it interrupts is dropped with it.
    if (Math.abs(moved) > GLIDE_MAX_WRITE_PX) {
      stopSlide()
      return
    }
    // The gap between arrivals is the pulse a slide is timed to: a slide that
    // outlives that gap is still moving when the next piece lands, and starts
    // its restart from a distance it had not paid back yet, so the column is
    // drawn further below the tail with every piece. A faster arrival bounds
    // the slide at once; a slower one eases toward its own pace. Only arrivals
    // set it — a shrink is not a piece of the answer.
    if (moved > 0) {
      const at = performance.now()
      if (grewAt > 0) {
        const gap = at - grewAt
        grewEvery = grewEvery === 0 ? gap : Math.min(gap, grewEvery * (1 - GLIDE_GAP_SHARE) + gap * GLIDE_GAP_SHARE)
      }
      grewAt = at
    }
    if (!slideWanted(flow)) return
    startSlide(flow, scroller, moved)
  }

  return {
    sync,
    stop: stopSlide,
    holdCheck,
    release() {
      // The subscription and the hold mark go; a slide still running is
      // cancelled in this same pass, so no frame writes after the feature is off.
      if (stopSize !== null) stopSize()
      stopSize = null
      releaseHold()
      stopSlide()
      streamEndedAt = Number.NEGATIVE_INFINITY
      resyncPending = false
      grewAt = 0
      grewEvery = 0
      runningRows.release()
      thinkRows.release()
      runningMarks.release()
      column = null
    },
  }
}
