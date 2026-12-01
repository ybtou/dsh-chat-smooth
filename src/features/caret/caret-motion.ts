import { observeSize, subscribeMutations } from '@dsh-chat-smooth/engine/bus'
import { requestFrame } from '@dsh-chat-smooth/engine/frame'
import { CARET_ATTR, QUIET_ATTR } from '../../constants'
import { CARET_MOTION_OFF } from '../../contracts/prefs'
import { caretSurfaceOf } from './surface'
import { drawCaret } from './motion/draw'
import { bindCaretEvents } from './motion/events'
import { noteFacesLoaded, noteMeasuredFamily } from './motion/faces'
import { adoptCaretColour, type CaretHostEdge, type CaretHostShape, nativeCaretColour, readHostEdge, readHostShape } from './motion/host'
import { type CaretLayer, hideCaret, layerFor, releaseCaret } from './motion/layer'
import { caretClipToField, caretMeasurePlain } from './motion/measure-plain'
import { caretMeasureRich, forgetEmptyLineSpots } from './motion/measure-rich'
import { CARET_FOCUS_SETTLE_MS, type CaretReading } from './motion/params'

/**
 * The composer caret's motion: the browser's own caret is pressed down and one
 * is drawn in its place, so moving it can carry a transition.
 *
 * The browser's caret has no animatable property beyond its colour and its
 * blink, so a transition has only one road: make it transparent and draw one.
 * The contenteditable input is measured through the collapsed Range the browser
 * keeps; a textarea in the seat or a field of the skin's own is measured through
 * a hidden mirror (measure-plain.ts).
 *
 * What the switch means:
 *
 *   typing  the caret is drawn and every move transitions;
 *   off     nothing is taken over at all: no drawn caret, no mark, the browser's
 *           own caret throughout. That road is also the fallback, because the
 *           one way this effect really hurts a reader is a caret that cannot be
 *           seen.
 *
 * Two more rules, both measured in a real Chromium: the first frame the drawn
 * caret appears writes its place with no transition (otherwise it slides in
 * from wherever it last was), and a measurement that fails hands the native
 * caret back rather than leaving the surface with none.
 */

/** What the read phase resolved, for the write phase of the same frame. */
interface CaretPlan {
  /** The motion is off: every drawn caret goes, and the mark with it. */
  off: boolean
  target: HTMLElement | null
  host: HTMLElement | null
  hostRect: DOMRect | null
  reading: CaretReading | null
  /** The native caret's colour, read before the mark is written. */
  colour: string | null
  /** The host's padding-box border and scroll, read with the box. */
  hostEdge: CaretHostEdge | null
  /** The host's display and position, read when no layer stands on it yet. */
  hostShape: CaretHostShape | null
}

/**
 * Draw the caret in place of the browser's own, for the whole page.
 *
 * @param read - reads the mode in force now; it is read on every frame's sync,
 *     so changing it at runtime needs no reinstall.
 * @returns { resync, dispose }: resync queues a sync for the next frame, dispose
 *     takes every listener, drawn caret and mark away.
 */
export function createCaretMotion(read: () => string) {
  /** One drawn state per editable surface; only one surface holds the focus at a time, so this usually holds one. */
  const layers = new Map<HTMLElement, CaretLayer>()
  /** A sync is already queued for the next frame. */
  let queued = false
  /** Cancels the frame queued; null when there is none, so dispose can cancel it. */
  let cancelFrame: (() => void) | null = null
  /** The settle a focus change waits out before the surface is looked at again. */
  let focusSettleTimer: number | null = null
  /**
   * Cancels the one-off frame that gives the transition back after an instant
   * landing; null when there is none, so dispose can cancel it too — an
   * untracked frame here would outlive the teardown and write into a released
   * layer.
   */
  let cancelTransitionFrame: (() => void) | null = null
  /**
   * The settle after an input-method composition: a commit need not fire
   * `selectionchange`, so the caret is measured once the browser has landed the
   * committed selection.
   */
  let cancelCompositionFrame: (() => void) | null = null
  /**
   * After dispose, nothing acts.
   *
   * A frame callback and the two timers behind syncAfterFocusChange can still be
   * in flight; letting them run would rebuild the drawn caret and re-attach the
   * observer after the native caret's mark is gone — leaving a reader with
   * neither.
   */
  let disposed = false
  /**
   * The last move was the End key.
   *
   * One offset at a soft wrap has two places: the previous line's end and the
   * next line's start. A textarea does not say which side it means, and Chromium
   * draws at the line's end after End and at its start otherwise — so this is
   * remembered.
   */
  let endKeyed = false
  /**
   * Where the measuring probes are built. It is marked quiet, so the shared
   * scheduler never reads a measurement as a change; the probes are built and
   * removed inside it, in the same call.
   */
  const probeHome = document.createElement('div')
  probeHome.setAttribute(QUIET_ATTR, '')
  document.body.appendChild(probeHome)

  /** Give the transition back on the frame after an instant landing. */
  const queueTransitionFrame = (write: () => void) => {
    if (cancelTransitionFrame !== null) cancelTransitionFrame()
    cancelTransitionFrame = requestFrame({
      write() {
        cancelTransitionFrame = null
        write()
      },
    })
  }

  const queue = () => {
    if (disposed || queued) return
    queued = true
    // The measurement is a read and the drawing is a write: the pass's read
    // phase takes it, before any feature writes this frame. A read taken after
    // them pays for the layout they dirtied.
    cancelFrame = requestFrame({
      read() {
        resolve()
      },
      write() {
        cancelFrame = null
        queued = false
        if (disposed) return
        apply()
      },
    })
  }

  /** Any input answers the End leaning: what follows stands where the input landed. */
  const markTyped = () => {
    endKeyed = false
  }

  /** Note whether this move was End (with Shift it selects, and there is no caret to draw). */
  const noteKey = (event: KeyboardEvent) => {
    if (event.key === 'Shift' || event.key === 'Control' || event.key === 'Meta' || event.key === 'Alt') return
    endKeyed = event.key === 'End' && !event.shiftKey
  }

  /** Where a pointer lands is the browser's decision, so the last End's leaning no longer stands. */
  const clearEndKey = () => {
    endKeyed = false
  }

  /** A plain surface scrolled on its own: the drawn caret is not inside it and does not come along. */
  const followPlainScroll = (target: EventTarget | null) => {
    if (!(target instanceof HTMLTextAreaElement) && !(target instanceof HTMLInputElement)) return
    if (!layers.has(target)) return
    queue()
  }

  /**
   * An editable surface's content, editability or identity changed.
   *
   * selectionchange does not cover those silent changes: clearing a draft need
   * not move the selection and the browser fires nothing at all; on a session
   * switch the editor is still binding and contenteditable goes false for a
   * moment, the browser takes the focus away, and its return is another event
   * that never comes. The plain surface does not ride this: its content is not
   * in the DOM.
   */
  const onContentChange = () => {
    if (read() === CARET_MOTION_OFF) return
    queue()
  }

  /** The rich surfaces watched, each with what stops watching it. */
  const watchedSurfaces = new Map<HTMLElement, () => void>()

  /** Watch a rich surface. Watching the same one twice is idempotent; a surface that has left the page is let go here. */
  const observeComposer = (input: HTMLElement) => {
    for (const [surface, stop] of watchedSurfaces) {
      if (surface.isConnected) continue
      stop()
      watchedSurfaces.delete(surface)
    }
    if (watchedSurfaces.has(input)) return
    const stopMutations = subscribeMutations(input, {
      childList: true,
      subtree: true,
      characterData: true,
      attributeFilter: ['contenteditable', 'data-composer-input'],
    }, onContentChange)
    // Lines can change height with no edit and no selection event: the draft's
    // in-place rendering resizes them in a frame's write phase, after this
    // frame's measurement was read. The surface's size moving says so.
    const stopSize = observeSize(input, onContentChange)
    watchedSurfaces.set(input, () => {
      stopMutations()
      stopSize()
    })
  }

  /** The focus is on this surface and no caret has been drawn yet: the gap a session switch leaves. */
  const needsTakeover = () => {
    const active = document.activeElement
    if (!(active instanceof HTMLElement) || caretSurfaceOf(active) === null) return false
    return !active.hasAttribute(CARET_ATTR)
  }

  /**
   * Look again after a focus change.
   *
   * A session switch leaves a few frames between the focus leaving the old
   * surface and landing on the new one, with no event in between: the browser
   * moves the selection silently, and focusin does not even always arrive. Both
   * directions are listened for, since either can be the last word. Only a
   * surface not taken over yet is looked at again — an already drawn caret is
   * left alone, or its blink would restart.
   */
  const syncAfterFocusChange = () => {
    queue()
    // One settle at a time: a focus change during the wait replaces it, the way
    // the wait itself is about the surface the last change landed on.
    if (focusSettleTimer !== null) window.clearTimeout(focusSettleTimer)
    focusSettleTimer = window.setTimeout(() => {
      focusSettleTimer = null
      if (needsTakeover()) queue()
    }, CARET_FOCUS_SETTLE_MS)
  }

  /** The pass's read phase: whose caret this frame draws, and where it sits. */
  let plan: CaretPlan | null = null

  const resolve = () => {
    plan = null
    // off is absolute: the drawn caret and the mark go away together and the
    // native caret comes back. Keeping them only leaves the reader with none.
    if (read() === CARET_MOTION_OFF) {
      plan = { off: true, target: null, host: null, hostRect: null, reading: null, colour: null, hostEdge: null, hostShape: null }
      return
    }
    // An input-method composition keeps the same drawn caret width as ordinary
    // typing. Its collapsed range is measured where the IME puts it, and the
    // settle after compositionend measures the committed selection once more.
    const selection = document.getSelection()
    const active = document.activeElement
    const kind = active instanceof HTMLElement ? caretSurfaceOf(active) : null
    // A rich surface holding the focus is watched even before it is editable:
    // contenteditable goes false for a moment on a session switch, and watching
    // the attribute is the only way to catch its return.
    if (kind === 'rich' && active instanceof HTMLElement) observeComposer(active)
    // A caret only exists on the editable surface holding the focus: the hero
    // input has none, and with several sessions only one holds it. A selection
    // (a candidate word during composition included) has no caret.
    let target: HTMLElement | null = null
    let range: Range | null = null
    if (kind === 'rich' && active instanceof HTMLElement && active.isContentEditable
      && selection !== null && selection.isCollapsed && selection.rangeCount > 0) {
      const candidate = selection.getRangeAt(0)
      if (active.contains(candidate.startContainer)) {
        target = active
        range = candidate
      }
    }
    if (kind === 'plain' && (active instanceof HTMLTextAreaElement || active instanceof HTMLInputElement)
      && active.selectionStart === active.selectionEnd) {
      target = active
    }
    if (target === null) {
      plan = { off: false, target: null, host: null, hostRect: null, reading: null, colour: null, hostEdge: null, hostShape: null }
      return
    }
    const reading = target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement
      ? caretMeasurePlain(target, endKeyed, probeHome)
      : range === null ? null : caretMeasureRich(target, range, probeHome)
    // The faces this surface is drawn in are the ones whose arrival moves it.
    noteMeasuredFamily(target)
    // The layer's host is the surface's parent, and the drawn caret is placed
    // against its box: read here for the same reason the caret is.
    const host = target.parentElement instanceof HTMLElement ? target.parentElement : null
    // The native caret's colour is readable only while the mark is not written
    // yet, and reading it here keeps it in the frame's read phase.
    const colour = target.hasAttribute(CARET_ATTR) ? null : nativeCaretColour(target)
    plan = {
      off: false,
      target,
      host,
      hostRect: host === null ? null : host.getBoundingClientRect(),
      reading,
      colour,
      hostEdge: host === null ? null : readHostEdge(host),
      // A session switch brings a new input area, whose parent has no layer yet:
      // its style is read here, beside the box, where the write phase would
      // compute the styles of the transcript the switch just mounted.
      hostShape: host === null || layers.get(target)?.host === host ? null : readHostShape(host),
    }
  }

  /** The pass's write phase: the caret the read phase resolved is drawn. */
  const apply = () => {
    const pending = plan
    plan = null
    if (pending === null) return
    if (pending.off) {
      for (const [input, layer] of layers) releaseCaret(input, layer)
      layers.clear()
      return
    }
    const target = pending.target
    for (const [input, layer] of layers) {
      // A session switch replaces the whole input area, and answering a question
      // card or saving a queued row unmounts one whole; the caret that came
      // along goes with it.
      if (!input.isConnected) {
        releaseCaret(input, layer)
        layers.delete(input)
        // Its content watch goes too: a subscription left behind would keep the
        // removed surface and its subtree in the bus's registry.
        const stopWatching = watchedSurfaces.get(input)
        if (stopWatching !== undefined) {
          stopWatching()
          watchedSurfaces.delete(input)
        }
        continue
      }
      if (input === target) continue
      // The caret is not this surface's, or there is none: hide the drawn one and
      // give the native caret back. The mark only stands while a drawn caret
      // really exists, so taking it away is safe at any other time.
      hideCaret(layer)
      input.removeAttribute(CARET_ATTR)
    }
    if (target === null) return
    const layer = layerFor(target, pending.hostShape, { layers, observeComposer })
    if (layer === null) return
    // The mark is written only after a caret was really drawn. A measurement that
    // fails gives the native caret back: a transparent native caret beside no
    // drawn one is the one failure that really hurts a reader, so every failed
    // measurement returns to the start rather than holding on.
    const reading = pending.reading
    if (reading === null) {
      target.removeAttribute(CARET_ATTR)
      hideCaret(layer)
      return
    }
    if (!target.hasAttribute(CARET_ATTR) && pending.colour !== null) adoptCaretColour(pending.colour, layer.caret)
    // A plain surface's own scrolled-away part is not drawn. That is not a
    // failed measurement — the native caret is invisible there too — so the mark
    // still stands. The clip goes by the box the measurement read.
    const box = reading.field === null ? reading.box : caretClipToField(target, reading.field, reading.box)
    // The layer may have been rebuilt onto another host since the read, in which
    // case its box was not read and is read here.
    if (box === null || !(box.height > 0)) {
      // A box with no height draws a caret nothing can see, and the native one is
      // already pressed down by then: the field goes back to the browser's caret
      // rather than standing with no caret at all.
      target.removeAttribute(CARET_ATTR)
      hideCaret(layer)
      return
    }
    const sameHost = layer.host === pending.host
    drawCaret(layer, box, sameHost ? pending.hostRect : null, sameHost ? pending.hostEdge : null, {
      isDisposed: () => disposed,
      queueTransitionFrame,
    })
    target.setAttribute(CARET_ATTR, '')
  }

  /** A field's words changed: the caret is measured again. */
  const fieldInput = (target: EventTarget | null) => {
    if (target instanceof Element && caretSurfaceOf(target) !== null) queue()
  }

  /**
   * A composition starts: the next frame draws at the composition's selection.
   * A composition ends: the browser may update the committed selection after
   * this event without another `selectionchange`, so measure again once a frame
   * has passed.
   */
  const compositionStart = () => queue()
  const compositionEnd = () => {
    if (cancelCompositionFrame !== null) cancelCompositionFrame()
    cancelCompositionFrame = requestFrame({
      write() {
        cancelCompositionFrame = null
        queue()
      },
    })
  }

  /** The shipped faces arrive after the first frame and wrap differently, so the caret is measured again. */
  const facesLoaded = (event: FontFaceSetLoadEvent) => {
    if (!noteFacesLoaded(event.fontfaces)) return false
    // Every empty-line reading taken before the face is wrong now; the plain
    // readings carry the generation in their key and drop themselves.
    forgetEmptyLineSpots()
    return true
  }

  const unbind = bindCaretEvents({
    sync: queue,
    afterFocusChange: syncAfterFocusChange,
    typed: markTyped,
    key: noteKey,
    clearEndKey,
    plainScroll: followPlainScroll,
    fieldInput,
    compositionStart,
    compositionEnd,
    facesLoaded,
  })

  return {
    resync: queue,
    dispose: () => {
      disposed = true
      if (cancelFrame !== null) cancelFrame()
      cancelFrame = null
      if (cancelTransitionFrame !== null) cancelTransitionFrame()
      cancelTransitionFrame = null
      if (focusSettleTimer !== null) window.clearTimeout(focusSettleTimer)
      focusSettleTimer = null
      if (cancelCompositionFrame !== null) cancelCompositionFrame()
      cancelCompositionFrame = null
      unbind()
      for (const stop of watchedSurfaces.values()) stop()
      watchedSurfaces.clear()
      for (const [input, layer] of layers) releaseCaret(input, layer)
      layers.clear()
      probeHome.remove()
    },
  }
}
