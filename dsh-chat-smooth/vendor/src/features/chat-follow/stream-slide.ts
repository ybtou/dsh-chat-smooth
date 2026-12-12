import { CHAT_RUNNING_SELECTOR, CONVERSATION_SCROLL_SELECTOR, DISCLOSURE_HEADER_SELECTOR, DISCLOSURE_ROW_SELECTOR, EXPANDED_ATTRIBUTE, FOLLOWING_TAIL_SELECTOR, PROCESS_BODY_SELECTOR, PROCESS_EXPANDED_MODE_ATTRIBUTE, SHIMMER_SELECTOR, STREAMING_SELECTOR, THINK_ROW_SELECTOR } from '@dsh-smooth-chat/contracts/dom'
import { observeMarker, observeMatches, observeSize } from '@dsh-smooth-chat/engine/bus'
import { conversationColumn } from '@dsh-smooth-chat/engine/chat-dom'
import { requestFrame } from '@dsh-smooth-chat/engine/frame'
import { readerScrollPosition, readerScrollRevision, writeScroll } from '@dsh-smooth-chat/engine/scroll-owner'
import { stepSpring } from '@dsh-smooth-chat/engine/spring'
import { FOLLOW_HOLD_ATTR } from '../../constants'
import { motionReduced } from '../../core/prefs'

/** Content is streaming: the host writes both marks, and only then is there a follow to lose. */
const FOLLOW_RUNNING_SELECTOR = STREAMING_SELECTOR + ', ' + SHIMMER_SELECTOR

/** One frame at 60 Hz, for the first frame of a run, which has no interval yet. */
const NOMINAL_FRAME_MS = 16.7
/**
 * What counts as arrived: half a pixel left and slower than a pixel a second.
 *
 * A tenth was too fine to reach. The spring's approach is asymptotic, and measured
 * on a finished answer it came to rest at 0.11 px — just past the threshold, so the
 * landing never fired: the offset stayed on the column for good, and the glide asked
 * for another frame every frame from then on. Half a pixel is under what a reader can
 * see, and the landing now pays back the distance the scroller actually took (see
 * `landSlide`), so a residual that size cannot show up as a bounce.
 */
const LANDING_PX = 0.5
const LANDING_VELOCITY_PX_PER_SEC = 1
/**
 * The most the column may be held back for characters that are not drawn yet.
 *
 * The cap above is about how far a slide may trail the host's pin; this one is about
 * how far the column may be parked while the fade catches up, and the two answer
 * different questions. A fence landing mid-stream needs the whole of its height
 * carried, or it blinks into place; the fade needs the queue's height and no more,
 * and holding it by a screen turned one batch into a long push down and walk back.
 */
const HOLD_BACK_MAX_PX = 120
/** Frames a refused landing's offset waits for its claim before it is dropped. */
const GIVE_BACK_ATTEMPTS = 30
/**
 * A single frame's growth past which the change is a re-layout, not a stream.
 *
 * A stream grows the column a line at a time. Something larger in one frame is
 * markdown reflowing — a fence landing, a table mounting — and it still wants a
 * slide: the reader would rather see the new block come up than blink into place.
 * Only a growth larger than the viewport cannot be slid at all, because there is no
 * distance on screen to travel, so that one is accepted outright.
 *
 * This was 240 and a fence arriving mid-stream jumped 494 pixels: bigger than the
 * threshold, so it was accepted whole, on top of an offset already standing.
 */
const STRUCTURAL_GROWTH_PX = 120
/**
 * Characters left waiting inside the viewport before the column is held back.
 *
 * A line or so of the queue is the fade the reader is watching; holding all of it
 * out of sight made the column step back on every batch that landed and come
 * forward again as it was drawn — a breathing the reader noticed more than the
 * blank stretch it removed. Measured on a real page with a two-hundred-character
 * opening batch: the offset reached 158px whole, and 63px with this allowance.
 */
const HOLD_BACK_FREE_CHARS = 32
/**
 * How much of the undrawn text's height the column is held back by.
 *
 * Part of it, not all: what is behind by more than a line is still pushed below
 * the viewport, just not by its whole height, so the step back is smaller than
 * the gap it closes. At one it was the whole paragraph and the column retreated
 * by everything the fade still owed.
 */
const HOLD_BACK_SHARE = 0.6

/**
 * The slide running now: the distance still standing between the column and
 * where the host put it, the velocity carried between frames, the elements
 * counter-slid so they stand still, and the frame that advances it.
 */
interface RunningSlide {
  flow: HTMLElement
  lag: number
  velocity: number
  counters: HTMLElement[]
  cancel: () => void
}

// ---------- the stream slide (D95) ----------
//
// While work is streaming and the reader is at the end, the host follows by
// writing the end outright the moment content grows, so the text above the
// last line would be pushed up in one frame on every burst. The host's write
// stands; in the same frame, before it paints, the column is put back down by
// the growth and slid to rest on the compositor. No position is written and
// no layout is asked for: the host's follow stays on through the stream.
//
// The slide is a spring, not a stylesheet curve. A CSS animation restarts from a
// distance it has not paid back whenever the next piece of the answer lands, so a
// burst arrives with the column standing further below the tail each time. The
// spring carries its velocity across those restarts — a second growth mid-flight
// is only a wider gap to close — which is the follow engine of
// `dsh-smooth-stream` (Laplace-bit/dsh-smooth-stream) driving this plugin's
// transform compensation. The curve itself stays this project's own
// (engine/spring.ts): the two halves are the motion and the way it is followed.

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

function blockSize(entry: ResizeObserverEntry) {
  const size = entry.borderBoxSize
  return size !== undefined && size.length > 0 ? size[0].blockSize : entry.contentRect.height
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
 * @param options.pendingChars - how many characters are on the column but not
 *     yet drawn (the character fade's handle).
 * @param options.takeLaidOutChars - how many characters were written since the
 *     slide last measured, and the tally forgotten.
 */
export function createStreamSlide(options: {
  foldBusy: () => boolean
  submissionHeld: () => boolean
  readerAway: () => boolean
  pendingChars: () => number
  takeLaidOutChars: () => number
}): StreamSlide {
  const { foldBusy, submissionHeld, readerAway, pendingChars, takeLaidOutChars } = options
  /** The flow column the slide reads growth from. */
  let column: HTMLElement | null = null
  let stopSize: (() => void) | null = null
  /** Whether the size subscription's first report for the current column has been taken as its baseline. */
  let armed = false
  /** The scroller position after the previous resize batch; null until the first report. */
  let lastScrollTop: number | null = null
  /** The held position's revision at that batch: new travel alone may use the owner's absolute position. */
  let lastReaderRevision = 0
  /** A landing whose scroll write was refused, waiting for the claim to clear. */
  let retryGiveBack: { flow: HTMLElement, counters: HTMLElement[], lag: number, attempts: number } | null = null
  /**
   * The slide running now, or null when the column stands where the host put it.
   */
  let glide: RunningSlide | null = null
  /** The column's height as the slide last saw it; the growth a frame is measured against. */
  let height = 0
  /** The previous frame's timestamp, for the interval; zero when no frame has run yet. */
  let glideAt = 0
  /** The column the hold mark (FOLLOW_HOLD_ATTR) is on, or null while no door holds it. */
  let heldColumn: HTMLElement | null = null

  /**
   * The live turn's own row and thinking rows, kept current by the bus (D40):
   * the stream slide counter-slides both the bottom waiting row and any top-stuck
   * expanded thinking header so neither jumps while the column glides (D95).
   */
  const runningRows = observeMatches<HTMLElement>(CHAT_RUNNING_SELECTOR)
  /**
   * Thinking rows the reader has open, kept current as the attribute arrives and
   * leaves (D40). The counter-slide is for an open row's stuck header; a closed
   * row was never part of it, and walking every thinking row of a long
   * transcript on each growth is that transcript's size paid per streamed piece.
   */
  const openThinkRows = observeMarker<HTMLElement>(`${THINK_ROW_SELECTOR}[${EXPANDED_ATTRIBUTE}]`)
  /**
   * Whether content is arriving right now: the mark the host writes while it
   * streams. It rides the newest block — the answer the flow is writing — so
   * the query starts from the end of the column; a mark standing anywhere else
   * is read off the bus's registry, which hears the attribute arrive, so the
   * transcript is never walked for it.
   */
  const runningMarks = observeMarker<HTMLElement>(FOLLOW_RUNNING_SELECTOR)
  const streaming = () => {
    const flow = conversationColumn()
    if (flow === null) return false
    let block = flow.lastElementChild
    for (let at = 0; at < 3 && block !== null; at += 1, block = block.previousElementSibling) {
      if (block.querySelector(FOLLOW_RUNNING_SELECTOR) !== null) return true
    }
    return runningMarks.all().some((mark) => flow.contains(mark))
      // A turn that is running owns every row put on it: a tool call, a thinking
      // row and an injected context block carry no streaming mark of their own,
      // and each of them grows the column in one step. Standing the slide down
      // for them would hand exactly those arrivals back to the host's jump.
      || flow.querySelector(CHAT_RUNNING_SELECTOR) !== null
  }

  /** Whether this growth is slid: the streaming mark is the gate. */
  const slideWanted = (flow: HTMLElement) => {
    // The reader's animation choice means "no animation": nothing to slide.
    if (motionReduced()) return false
    // The reader's own message is taking its place: the host's jump to it
    // stands, and an entrance measured against the row's own box — the flight's
    // landing — would be moved by a slide's offset.
    if (submissionHeld()) return false
    if (!streaming()) return false
    if (readerAway()) return false
    if (foldBusy()) return false
    // The host's own mark that it follows the end, an attribute read: without
    // it this frame's growth was not pinned, and sliding would move content
    // that never went up.
    return flow.closest(FOLLOWING_TAIL_SELECTOR) !== null
  }

  /**
   * Put every element this slide moved back where it was found, and drop the slide.
   *
   * @param giveBack - whether to hand the carried distance back to the scroll
   *   position. The offset stands in for a position the host already wrote, so
   *   taking it off the column moves every character on that column by that
   *   distance in one frame. That is the jump a reader sees the moment they scroll
   *   while an answer is still arriving: the reader's own intent ends the slide
   *   (follow-guard.ts), and the whole transcript snapped by whatever the spring
   *   had not paid back yet. Handing it to the scroll position instead keeps the
   *   picture still; the two are the same view by construction.
   */
  const landSlide = (giveBack = true) => {
    const running = glide
    if (running === null) return
    glide = null
    running.cancel()
    const scroller = running.flow.closest(CONVERSATION_SCROLL_SELECTOR)
    // How much of the scroller's height the offset was actually contributing. Read
    // rather than assumed: a transform on a descendant is part of the scrollable
    // overflow, but how much of it lands there is the browser's business — a
    // `contain` or a `will-change` on the column can keep it out entirely. Paying
    // back a distance the scroller never took is the blank strip under a finished
    // answer: the position moves up by the offset while the content does not.
    const before = scroller === null ? 0 : scroller.scrollHeight
    const scrollBefore = scroller === null ? 0 : scroller.scrollTop
    // Whether the scroller was standing at its end, read from the position rather than
    // from the follow attribute. The attribute is the host's own mark and it is gone by
    // the time an answer finishes — which is exactly the moment this matters, because
    // the host pins to the end once more on completion, and that pin includes the
    // offset. Paying the offset back after such a pin leaves the column that far above
    // its own end, with nothing left to grow and re-pin it: the blank strip under a
    // finished answer.
    const atEnd = scroller !== null && before - scroller.clientHeight - scrollBefore <= running.lag + 1
    // The offset is removed, never written back to a value read earlier: that
    // value may be another slide's, and restoring it would leave the column
    // standing at a distance nothing would ever pay back.
    running.flow.style.removeProperty('transform')
    for (const counter of running.counters) {
      if (counter.isConnected) counter.style.removeProperty('transform')
    }
    if (!giveBack || running.lag <= 0.5 || scroller === null) return
    const after = scroller.scrollHeight
    const contributed = Math.max(0, before - after)
    const target = atEnd
      ? Math.max(0, after - scroller.clientHeight)
      : Math.max(0, scrollBefore - contributed)
    const accepted = writeScroll(scroller, target, 'reader')
    // A refused write leaves that distance unpaid. The next pin from the host pushes
    // the column back down: one visible bounce per landing, at the moment the answer
    // stops growing. So the offset stays until it can be handed over, and a frame
    // tries again.
    if (!accepted) {
      retryGiveBack = { flow: running.flow, counters: running.counters, lag: contributed, attempts: 0 }
      scheduleGiveBack()
    }
  }

  /**
   * Hand a refused landing's offset over on a later frame.
   *
   * The claim that refused it is usually the reader's own, and it clears within a
   * frame or two of the reader's gesture ending. Only after that has been given a
   * fair chance is the offset dropped, because a column left standing at a distance
   * nothing will pay back is worse than the bounce this is here to remove.
   */
  const scheduleGiveBack = () => {
    const pending = retryGiveBack
    if (pending === null) return
    if (pending.attempts >= GIVE_BACK_ATTEMPTS) {
      retryGiveBack = null
      pending.flow.style.removeProperty('transform')
      for (const counter of pending.counters) {
        if (counter.isConnected) counter.style.removeProperty('transform')
      }
      return
    }
    requestFrame({
      write() {
        const state = retryGiveBack
        if (state !== pending) return
        state.attempts += 1
        const scroller = pending.flow.closest(CONVERSATION_SCROLL_SELECTOR)
        // The transform is already off by the time this runs, so the bottom read here
        // is the real one and the carried distance is only used away from the tail.
        // See `landSlide`.
        const target = scroller === null
          ? 0
          : pending.flow.closest(FOLLOWING_TAIL_SELECTOR) !== null
            ? Math.max(0, scroller.scrollHeight - scroller.clientHeight)
            : Math.max(0, scroller.scrollTop - pending.lag)
        if (scroller !== null && writeScroll(scroller, target, 'reader')) {
          retryGiveBack = null
          pending.flow.style.removeProperty('transform')
          for (const counter of pending.counters) {
            if (counter.isConnected) counter.style.removeProperty('transform')
          }
          return
        }
        scheduleGiveBack()
      },
    })
  }

  /** End the running slide where it is: the column and its counter-slid elements land at rest together. */
  const stopSlide = () => landSlide()

  /** Expanded thinking headers currently stuck against the outer scroller's top edge (D95). */
  const stuckThinkHeaders = (flow: HTMLElement, scroller: Element | null): HTMLElement[] => {
    if (scroller === null) return []
    const found: HTMLElement[] = []
    let scrollerTop: number | null = null
    const all = openThinkRows.all()
    for (let i = all.length - 1; i >= 0; i -= 1) {
      const think = all[i]
      if (!flow.contains(think)) continue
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
   * Draw the slide at the distance the spring holds right now.
   *
   * The column carries the distance and each counter-slid element carries the
   * same distance reversed, so the two cancel and a pinned row or a stuck
   * thinking header stands still while everything above it travels. `transform`
   * is the compositor's own property: writing it here costs no layout, which is
   * why no scroll position and no box is asked for.
   *
   * `translate3d` rather than `translateY`, and the distance is *not* rounded.
   * The 3-D form puts the column on the compositor, where a layer is sampled at a
   * subpixel offset instead of being rasterised again — so a fractional distance
   * is drawn as a fractional distance and the glyphs are not re-anti-aliased each
   * frame. Rounding was tried and removed: while an answer streams the offset
   * spends most of its time near zero, and a rounded offset flickers between 0 and
   * 1px from one frame to the next, which is the slight upward tick a reader sees.
   */
  const writeOffset = (running: RunningSlide) => {
    const offset = running.lag
    // Below a visible sliver there is nothing to draw, and leaving the property
    // off keeps the column out of the compositor while no slide is running.
    if (offset < 0.05) {
      running.flow.style.removeProperty('transform')
      for (const counter of running.counters) {
        if (counter.isConnected) counter.style.removeProperty('transform')
      }
      return
    }
    running.flow.style.transform = `translate3d(0, ${offset}px, 0)`
    for (const counter of running.counters) {
      if (!counter.isConnected) continue
      counter.style.transform = `translate3d(0, ${-offset}px, 0)`
    }
  }

  /**
   * Ask the next frame to pay back another slice of the distance.
   *
   * One frame at a time, requested again from inside the frame that ran: the
   * spring is read where it stood at the last frame, so the interval it
   * integrates is the real one and a busy frame is not replayed as a jump.
   */
  const scheduleGlide = (running: RunningSlide) => {
    running.cancel = requestFrame({
      write(now) {
        if (glide !== running) return
        const previous = glideAt
        glideAt = now
        const elapsed = previous === 0 ? NOMINAL_FRAME_MS : now - previous
        // The spring always pays toward zero; the undrawn tail is a floor, not a
        // destination.
        //
        // Chasing the tail made the column swing: each batch pushed the target up by
        // a paragraph and each frame drawn brought it back down, so the offset
        // travelled two hundred pixels and back over and over — measured at seventy
        // reversals in a hundred and twenty frames, twenty-seven pixels between two
        // of them. That is the stutter the reader feels, and it is the target moving,
        // not the spring.
        //
        // As a floor nothing pulls the column up: it only stops the payback from
        // going below what the undrawn text needs. A stream that is keeping up sits
        // at the floor and never moves; one that is behind keeps its place until it
        // is drawn.
        const floor = holdBack()
        const step = stepSpring(running.lag, running.velocity, 0, Math.max(0, elapsed) / 1000)
        running.lag = Math.max(step.position, floor)
        running.velocity = step.velocity
        // Landing is only for a column that owes nothing: the queue is empty and the
        // offset is a tenth of a pixel from where it belongs, slower than a pixel a
        // second.
        //
        // Landing while the queue still held characters is what made the glide stutter:
        // the offset reached the undrawn tail, `landSlide` took the transform off, the
        // next batch put it back — a reversal per batch, measured sixteen of them over
        // a hundred and twenty frames with a twenty-four pixel jump between two of them.
        // The column owes the undrawn tail for as long as it is there, and taking the
        // offset off and putting it back is not paying it.
        if (floor <= LANDING_PX
          && Math.abs(running.lag) <= LANDING_PX
          && Math.abs(running.velocity) <= LANDING_VELOCITY_PX_PER_SEC) {
          landSlide()
          return
        }
        writeOffset(running)
        scheduleGlide(running)
      },
    })
  }

  /**
   * How far the column is held back for characters that are on it but not yet
   * drawn, in pixels.
   *
   * The host pins the end the moment text grows, and the slide read only the
   * column: a paragraph that arrived in one batch was slid fully into view while
   * every character of it was still transparent. The reader looked at blank
   * space for as long as the fade took to fill it — and the faster the model
   * wrote, the longer that was, because the reveal was always a paragraph behind.
   *
   * So the destination is where the last drawn character ends, less two allowances
   * that keep the column from stepping back for every batch:
   *
   * - A line or so of the queue stays inside the viewport. That stretch is the
   *   fade the reader is meant to watch; holding it out of sight is what made the
   *   column breathe in and out on every arrival.
   * - What is further behind is held by part of its height and not all of it, so
   *   the step back is smaller than the gap it closes. The undrawn text still sits
   *   below the viewport — just not by its full height.
   *
   * The distance is counted, not measured: the fade never reads layout, and this
   * engine reads it only where it already does — the column's growth. A
   * character's height is that growth divided by the characters written for it
   * (`charHeight`), so a code block's lines and a table's cells count for what
   * they take, and nothing here forces a layout.
   *
   * Capped at HOLD_BACK_MAX_PX for the reason that cap gives: a queue the reveal is
   * still working through must not leave the answer half a screen behind.
   */
  const holdBack = () => {
    const beyond = Math.max(0, pendingChars() - HOLD_BACK_FREE_CHARS)
    return Math.min(HOLD_BACK_MAX_PX, beyond * charHeight * HOLD_BACK_SHARE)
  }

  /**
   * Put the column back down by this frame's growth and slide it to rest.
   *
   * A new growth mid-flight is only a wider gap to the same destination: the
   * spring keeps the velocity it carries, so a burst is glided as far as
   * STRUCTURAL_GROWTH_PX and no farther, and the distance never outgrows the
   * pace the pieces arrive at. The live turn's row is pinned to the scroller's
   * bottom (chat-wait.css) and would ride the column's offset, so it gets the
   * same offset reversed, written in the same frame: the two cancel and it stands.
   */
  const startSlide = (flow: HTMLElement, scroller: Element | null, from: number) => {
    if (!(from > 0)) return
    if (glide !== null) {
      if (glide.flow === flow) {
        // A growth mid-flight is only a wider gap: the spring keeps the velocity
        // it already carries, so the column never restarts from a distance it
        // had not paid back yet.
        glide.lag = from
        return
      }
      // The column was replaced under a running slide: this one is a new subject.
      landSlide()
    }
    const counters: HTMLElement[] = []
    const pinned = runningRows.all().find((row) => flow.contains(row)) ?? null
    if (pinned !== null) counters.push(pinned)
    for (const header of stuckThinkHeaders(flow, scroller)) counters.push(header)
    const running: RunningSlide = { flow, lag: from, velocity: 0, counters, cancel: () => {} }
    glide = running
    glideAt = 0
    writeOffset(running)
    scheduleGlide(running)
  }

  /**
   * Fold this frame's growth into the offset the column carries.
   *
   * The measure is the column's own border box, not the change in `scrollTop`.
   * A transform extends the scroller's overflow by exactly its offset, so the
   * `scrollHeight` the host pins against already contains the offset standing
   * right now: the distance the position moved is the growth *plus* whatever the
   * spring paid back, and adding that back every frame compounds — measured, the
   * offset climbed 22 → 67 → 90 → 158px while the answer streamed, and the
   * picture a reader saw went up and down by about twenty pixels a frame. A
   * border box is a layout size: no transform of the element changes it, so the
   * growth read here is the growth and nothing else.
   *
   * A negative growth narrows the offset the same way, which is what a re-render
   * that replaces a taller row does.
   */
  const applyGrowth = (flow: HTMLElement, scroller: Element | null, grew: number) => {
    if (grew === 0) return
    // A growth this large in one frame is a re-layout, not a stream: markdown
    // mounting a table, a list and a fence at once reflows the column by a screen or
    // more. Holding that back pushes the answer down by the whole of it and then
    // walks it back over the next second — measured, the offset sat at 240 px
    // (240) for the entire fade and the picture drifted backwards 0.7 px over ninety
    // frames while 37 reversals of about a pixel each passed through it. What the
    // reader sees is the column bobbing.
    //
    // The host's pin is already the new place for the column, and a slide cannot
    // make a screenful of new content slide: the distance is larger than the screen.
    // So it is accepted, and the next streamed growth slides from there.
    if (grew > STRUCTURAL_GROWTH_PX) {
      // Given back, not dropped: the offset this slide was carrying stands for a
      // position the host already wrote, so taking it off the column without handing
      // it to the scroll position moves every character on the column by that
      // distance in one frame. That is the jump a reader sees right after sending —
      // the offset was up to a hundred pixels and it went to zero instantly. Handing
      // it over keeps the picture still; the two are the same view by construction.
      landSlide(true)
      const landed = scroller?.scrollTop ?? null
      if (landed !== null) lastScrollTop = landed
      return
    }
    if (glide !== null && glide.flow === flow) {
      // Only the growth is taken here, exactly as it was: the host has already
      // pinned the end by this much, so this distance and the growth cancel and
      // the settled text does not move. The queue's own distance is not added
      // here — it is the spring's destination (see `holdBack`), and a jump to it
      // would be content dropping the moment a batch lands.
      const next = Math.min(STRUCTURAL_GROWTH_PX, glide.lag + grew)
      if (next <= 0) {
        // The growth has already given back everything this slide was holding.
        landSlide(false)
        return
      }
      glide.lag = next
      // Draw it now, in the same turn as the growth. The host's pin has already
      // moved the scroll position by this much, so until the offset is written the
      // picture sits short by the whole growth — and the next frame is when it would
      // otherwise be written, which puts the settled text a whole growth down for
      // one frame before the spring starts paying it back.
      writeOffset(glide)
      return
    }
    // Only growth leaves content that needs putting back.
    if (grew > 0) startSlide(flow, scroller, Math.min(STRUCTURAL_GROWTH_PX, grew))
  }

  /**
   * Take off an offset no glide is going to pay back.
   *
   * A column that still carries a transform with no slide running is displaced by a
   * distance nothing will ever release. The scroller's end is that far below the
   * answer, and since the answer has stopped growing nothing pins it back — the
   * reader is left looking at a strip of nothing under the last line.
   */
  const releaseStaleOffset = (flow: HTMLElement, scroller: Element | null) => {
    if (flow.style.transform === '') return
    const before = scroller === null ? 0 : scroller.scrollHeight
    const scrollBefore = scroller === null ? 0 : scroller.scrollTop
    const atEnd = scroller !== null && before - scroller.clientHeight - scrollBefore <= 1
    flow.style.removeProperty('transform')
    // The counters the slide would have carried, found the same way it found them.
    const pinned = runningRows.all().find((row) => flow.contains(row)) ?? null
    if (pinned !== null) pinned.style.removeProperty('transform')
    for (const header of stuckThinkHeaders(flow, scroller)) header.style.removeProperty('transform')
    if (scroller === null) return
    const after = scroller.scrollHeight
    // At the end, the end: the strip is exactly what this removes.
    if (atEnd) writeScroll(scroller, Math.max(0, after - scroller.clientHeight), 'reader')
  }

  /** Take the hold mark off the column carrying it. */
  const releaseHold = () => {    if (heldColumn === null) return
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
   * subscription's first report is the baseline instead.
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
    column = flow
    armed = false
    height = 0
    lastScrollTop = null
    lastReaderRevision = 0
    if (flow === null) return
    stopSize = observeSize(flow, onResize, { afterHost: true })
  }

  /**
   * Keep the door's hold mark on the column while a door rolls: the door takes
   * the host's follow away until the fold hands it back (fold-glide-parts.ts),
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
   * The column's own box is what grows while text streams, and a resize is the
   * moment the host has just pinned the end: read the growth this frame
   * brought and slide it, or give it back to a reader holding it.
   */
  const onResize = (entries: ResizeObserverEntry[]) => {
    const flow = column
    let grew = 0
    for (const entry of entries) {
      if (flow === null || entry.target !== flow) continue
      const box = blockSize(entry)
      // The subscription's first report for a column is its height as mounted:
      // the baseline a later growth is measured against, never a growth itself.
      if (!armed) {
        armed = true
        height = box
        const scroller = flow.closest(CONVERSATION_SCROLL_SELECTOR)
        lastScrollTop = scroller?.scrollTop ?? 0
        lastReaderRevision = scroller === null ? 0 : readerScrollRevision(scroller)
        continue
      }
      grew += box - height
      height = box
    }
    // Before any return: a growth and the characters written for it are one
    // observation, and whichever way this batch goes they leave the tally together.
    learnCharHeight(grew)
    const scroller = flow?.closest(CONVERSATION_SCROLL_SELECTOR) ?? null
    const scrollTop = scroller?.scrollTop ?? null
    const previousScrollTop = lastScrollTop
    const revision = scroller === null ? 0 : readerScrollRevision(scroller)
    const readerMoved = revision !== lastReaderRevision
    lastScrollTop = scrollTop
    lastReaderRevision = revision
    holdCheck()
    if (flow === null) return
    if (readerAway()) {
      holdGrowth(flow, previousScrollTop, readerMoved)
      if (scroller !== null) {
        lastScrollTop = scroller.scrollTop
        lastReaderRevision = readerScrollRevision(scroller)
      }
      return
    }
    // The gate decides whether a slide is still wanted, not whether a running one
    // is torn off: the offset left is a position the host already wrote, and
    // dropping it in one frame is the jump a reader sees. A slide that stops being
    // wanted finishes its own decay and lands.
    if (!slideWanted(flow)) {
      // Nothing is streaming any more, so whatever offset is still on the column is
      // standing in for nothing: no character is going to be drawn into it. A glide
      // that is still running lands by itself; one that is not — and the column is
      // still displaced — has stopped without landing, and the offset would stay for
      // good, holding the answer that far above its own end. That is the blank strip
      // under a finished answer.
      if (glide === null) releaseStaleOffset(flow, scroller)
      return
    }
    applyGrowth(flow, scroller, grew)
  }

  /**
   * How tall a character is, in pixels, as the last growth showed it.
   *
   * Zero until a growth with characters behind it has been seen. It is an
   * average over what was written, so a block's short lines and a table's cells
   * land where the answer's own line height is, and a line wrap — many pixels for
   * few characters — pulls it up only for the stretch it took. The fade holds its
   * queue to about a line, so the estimate only ever has to be right at that scale.
   */
  let charHeight = 0
  /**
   * Learn a character's height from a growth and the characters written for it.
   *
   * The tally is taken whatever the growth: a batch the fade queued while the
   * reader was away still counts, and leaving it in the tally would charge the
   * next growth with characters that grew nothing.
   */
  const learnCharHeight = (grew: number) => {
    const written = takeLaidOutChars()
    if (written <= 0 || grew <= 0) return
    const seen = grew / written
    charHeight = charHeight === 0 ? seen : charHeight * 0.7 + seen * 0.3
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
      runningRows.release()
      openThinkRows.release()
      runningMarks.release()
      column = null
    },
  }
}
