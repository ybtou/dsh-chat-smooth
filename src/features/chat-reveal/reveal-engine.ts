import { subscribeMutations } from '@dsh-chat-smooth/engine/bus'
import { requestFrame } from '@dsh-chat-smooth/engine/frame'
import { inCurrentConversation, observeSession } from '@dsh-chat-smooth/engine/host'
import { isChatFoldToggle } from '../../shared/fold-toggle'
import { DARK_THEME_ATTRIBUTE, STREAMING_ATTRIBUTE, STREAMING_SELECTOR } from '@dsh-chat-smooth/contracts/dom'
import { CHAT_REVEAL_RUN_ATTR } from '../../constants'
import { createRevealScanner } from './reveal-diff'
import { createRevealPainter } from './reveal-paint'
import { CHAT_REVEAL_COLOR_VAR, CHAT_REVEAL_FOLD_QUIET_MS, CHAT_REVEAL_HIGHLIGHT_PREFIX, CHAT_REVEAL_STEPS, createRevealState } from './reveal-params'
import type { RevealState } from './reveal-params'

/**
 * The token reveal's engine, ported from dsh-chat-ux: new characters arrive
 * faint and settle to their own colour.
 *
 * The reveal is a change of the text's own alpha, not a swap of colours:
 * characters arrive faint and come to rest, with nothing repainted in some
 * highlight colour. ::highlight() accepts no opacity — its property set is
 * small and does not include it — so alpha rides on `color`, one rule per
 * step, which this feature's installer mounts from its own step sheet.
 *
 * The engine keeps its scope inside the streaming containers: the step rules
 * are scoped under [data-streaming], so elements outside one are filtered out
 * by their ancestor during style matching and pay nothing, and the observer
 * only looks at what changes inside a streaming container. The step count is
 * bounded by what those rules cost: eight steps across the fade already read as
 * continuous, and every step is another rule the page re-matches.
 *
 * A character is drawn the moment it arrives, at the faintest step, by a
 * synchronous paint right after the scan — a scheduled frame would leave one
 * frame of full-strength text, which the eye reads as a flash.
 */

/**
 * The engine's Custom Highlight table: one highlight per step, its segments
 * swapped every frame.
 *
 * @param registry - `CSS.highlights`, checked for existence by the factory.
 * @param HighlightConstructor - the page's `Highlight`, checked to be a function.
 */
function createRevealHighlights(registry: HighlightRegistry, HighlightConstructor: typeof Highlight) {
  /** One highlight per step: registered once, its segments swapped every frame. */
  const highlights: (Highlight | null)[] = new Array(CHAT_REVEAL_STEPS).fill(null)

  /** Unregister every step's highlight. */
  const clearHighlights = () => {
    for (let step = 0; step < CHAT_REVEAL_STEPS; step += 1) {
      if (highlights[step] === null) continue
      registry.delete(CHAT_REVEAL_HIGHLIGHT_PREFIX + step)
      highlights[step] = null
    }
  }

  /**
   * Swap this step's segments for this batch.
   *
   * The registry is written once per step, the first time it is used; after
   * that only the highlight's own segments change. Unregistering and
   * registering every step's name on each frame would make the browser
   * rebuild its highlight markers each time. A step that is empty this frame
   * is cleared rather than unregistered — the next frame very likely needs it.
   */
  const showStep = (step: number, ranges: StaticRange[]) => {
    let highlight = highlights[step] ?? null
    if (ranges.length === 0) {
      if (highlight !== null && highlight.size > 0) highlight.clear()
      return
    }
    if (highlight === null) {
      highlight = new HighlightConstructor()
      highlights[step] = highlight
      registry.set(CHAT_REVEAL_HIGHLIGHT_PREFIX + step, highlight)
    } else {
      highlight.clear()
    }
    for (const range of ranges) highlight.add(range)
  }

  return { clearHighlights, showStep }
}

/**
 * Publish an element's own colour to CHAT_REVEAL_COLOR_VAR.
 *
 * What matters is the colour the markdown layer actually paints — a link's
 * token, a syntax token, a list marker — not what this module last wrote.
 *
 * The read is a forced style resolution, and it lands right after the host's
 * mutation has left the page's styles stale, so it is kept out of the streamed
 * path as far as the colour allows. What decides an element's colour is the
 * page's light or dark theme and the element's place in the markdown layer's
 * markup — its tag, its class, and its parent's. That shape is the key a colour
 * is remembered under, once for every element shaped alike, rather than once
 * per element: the markdown layer rebuilds the block a streamed chunk lands in,
 * so a per-element memory missed on every chunk and read the same colour again
 * and again.
 *
 * A value inherited from an ancestor already is its colour (bold inside a
 * paragraph, body text inside a list item), so nothing is written then: an
 * inline style is a style invalidation, and it would wake anything else on
 * the page watching style attributes.
 *
 * @returns the publisher: give it the element a segment renders in.
 */
function createRunColorPublisher() {
  /** The colour last read for each shape; see the note above. */
  const colours = new Map<string, string>()
  /** The shape each published element was last read under. */
  const shipped = new WeakMap<Element, string>()

  /** What decides an element's colour: the theme and its place in the markup. */
  const shapeOf = (element: Element) => {
    const theme = document.body.hasAttribute(DARK_THEME_ATTRIBUTE) ? 'dark' : 'light'
    const parent = element.parentElement
    const parentShape = parent === null ? '' : `${parent.tagName}.${parent.getAttribute('class') ?? ''}`
    return `${theme}|${element.tagName}.${element.getAttribute('class') ?? ''}<${parentShape}`
  }

  return (element: HTMLElement | null) => {
    // A detached element paints nothing and has no computed colour to keep.
    if (element === null || !element.isConnected) return
    const shape = shapeOf(element)
    if (shipped.get(element) === shape) return
    shipped.set(element, shape)
    // The step rules name this mark as their subject (D107): the element that
    // carries text is the only thing a highlight can be drawn on, and marking it
    // once is what keeps each batch from re-matching the streaming block whole.
    if (!element.hasAttribute(CHAT_REVEAL_RUN_ATTR)) element.setAttribute(CHAT_REVEAL_RUN_ATTR, '')
    let color = colours.get(shape)
    if (color === undefined) {
      color = window.getComputedStyle(element).color
      colours.set(shape, color)
    }
    // Its own copy, or the one it would inherit from the element it sits in:
    // either already paints the colour, and an inline style is a style
    // invalidation nothing needs.
    if (element.style.getPropertyValue(CHAT_REVEAL_COLOR_VAR) === color) return
    if ((element.parentElement?.style.getPropertyValue(CHAT_REVEAL_COLOR_VAR) ?? '') === color) return
    element.style.setProperty(CHAT_REVEAL_COLOR_VAR, color)
  }
}

/**
 * Install the reveal engine: the step rules' mark, the scan observer, the
 * paint frames and the reader-fold guard.
 *
 * @returns the disposer, or null when this browser cannot draw the fade at all.
 *     The reader's animation choice is the installer's business
 *     (chat-reveal.ts), which has to take a running engine down with it.
 */
export function createChatRevealEngine() {
  const registry = globalThis.CSS?.highlights
  const HighlightConstructor = globalThis.Highlight
  if (registry === undefined || registry === null || typeof HighlightConstructor !== 'function') return null

  const state: RevealState = createRevealState()
  for (const container of document.querySelectorAll(STREAMING_SELECTOR)) state.historyContainers.add(container)

  const { clearHighlights, showStep } = createRevealHighlights(registry, HighlightConstructor)
  const publishRunColor = createRunColorPublisher()
  const paint = createRevealPainter(state, { clearHighlights, showStep, publishRunColor })
  const scan = createRevealScanner(state, { publishRunColor, paint, accepts: inCurrentConversation })
  let cancelBaseline: (() => void) | null = null
  // Per session: snapshots, text nodes, ranges and pending frames end on the broadcast (D91).
  const releaseSession = () => {
    cancelBaseline?.()
    cancelBaseline = null
    state.cancelPaintFrame?.()
    Object.assign(state, createRevealState())
    clearHighlights()
  }
  const stopSession = observeSession(() => {
    releaseSession()
    state.baselinePending = true
    // The broadcast only releases state before paint; scanning rides the next frame (D40).
    cancelBaseline = requestFrame({ write() { cancelBaseline = null; scan(null) } })
  })

  /**
   * Note the containers a fold is about to reflow.
   *
   * Pressing a thinking row is not the model emitting characters, but the row
   * it toggles lives inside a container that still carries data-streaming, and
   * when the folded summary happens to be a prefix of the expanded content the
   * mutation looks exactly like an append. The click is the only signal that
   * tells them apart, so it is caught before React's handler runs and the
   * containers it can reach are taken out of the reveal.
   */
  const rememberReaderFold = (event: Event) => {
    // This feature's own automatic folding is not the reader's intent: it
    // lands exactly where the reasoning stops and the answer begins.
    if (isChatFoldToggle()) return
    const target = event.target
    if (!(target instanceof Element)) return
    const until = performance.now() + CHAT_REVEAL_FOLD_QUIET_MS
    const ownContainer = target.closest(STREAMING_SELECTOR)
    if (ownContainer !== null) state.foldQuietUntil.set(ownContainer, until)
    // The control that triggers a fold can live outside the container it
    // reflows, so the subtree is swept too — on clicks only: a key event's
    // target is often the whole body, and sweeping its subtree would quiet
    // every streaming container on the page for one PageUp.
    if (event.type !== 'click') return
    for (const container of target.querySelectorAll(STREAMING_SELECTOR)) state.foldQuietUntil.set(container, until)
  }

  // Only changes inside a streaming container are looked at: a DOM change
  // anywhere else on the page (another plugin, the sidebar, a timer, the
  // composer) triggers no scan, and a change inside a container rescans only
  // that one. A full look is left to a container appearing, disappearing, or
  // gaining or losing data-streaming.
  const onRecords = (records: MutationRecord[]) => {
    let everything = false
    const touched = new Set<Element>()
    const changes = new Map<Element, MutationRecord[]>()
    for (const record of records) {
      // data-streaming is watched too: a streaming container is not always "a
      // newly inserted node" — when React adds the attribute to a div already
      // on the page it is one attribute change, and missing it would miss the
      // whole start of that answer.
      if (record.type === 'attributes') {
        everything = true
        continue
      }
      const target = record.target
      const element = target instanceof Element ? target : target.parentElement
      const container = element?.closest(STREAMING_SELECTOR) ?? null
      if (container !== null) {
        touched.add(container)
        const batch = changes.get(container) ?? []
        batch.push(record)
        changes.set(container, batch)
      }
      if (record.type !== 'childList' || everything) continue
      for (const added of record.addedNodes) {
        if (!(added instanceof Element)) continue
        if (added.matches(STREAMING_SELECTOR) || added.querySelector(STREAMING_SELECTOR) !== null) everything = true
      }
      for (const removed of record.removedNodes) {
        if (state.liveContainers.some(live => live === removed || removed.contains(live))) everything = true
      }
    }
    if (everything) scan(null)
    else if (touched.size > 0) scan(touched, changes)
  }
  const stopMutations = subscribeMutations(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributeFilter: [STREAMING_ATTRIBUTE],
  }, onRecords)
  document.addEventListener('click', rememberReaderFold, true)
  document.addEventListener('keydown', rememberReaderFold, true)
  scan(null)

  return () => {
    stopSession()
    stopMutations()
    document.removeEventListener('click', rememberReaderFold, true)
    document.removeEventListener('keydown', rememberReaderFold, true)
    releaseSession()
  }
}
