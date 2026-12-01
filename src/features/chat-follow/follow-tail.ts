import { FLOW_KIND_ATTRIBUTE, TURN_RAIL_SCROLLER_SELECTOR, TURN_RAIL_SELECTOR } from '@dsh-chat-smooth/contracts/dom'
import { conversationScroller, findFollowTailButton } from '@dsh-chat-smooth/engine/chat-dom'
import { createStamp } from '@dsh-chat-smooth/engine/dom'
import { inPageBox, inPagePixels, pageViewport } from '../../shared/page-zoom'

/** How far above the composer's top edge the host's back-to-end button floats. */
const FOLLOW_TAIL_AIR_PX = 12
/** Gap between the button's right edge and the composer card's right edge. */
const FOLLOW_TAIL_INSET_PX = 8
/** Clearance kept beside the turn rail's own column when the two would overlap. */
const FOLLOW_TAIL_RAIL_GAP_PX = 10
/** Clearance kept under a strip the host lays in the band above the composer. */
const FOLLOW_TAIL_STRIP_GAP_PX = 8
/**
 * Height below which an element in the band above the composer counts as a
 * strip laid there: the host's own controls, not the conversation's rows, which
 * reach further up than this.
 */
const FOLLOW_TAIL_STRIP_MAX_PX = 96
/** How far the button may climb to clear such a strip before it keeps its place. */
const FOLLOW_TAIL_STRIP_LIMIT_PX = 200
/** Spacing between the probes that walk the band above the composer. */
const FOLLOW_TAIL_PROBE_STEP_PX = 6
/** The button's fixed placement, written as numbers because the column moves under it. */
const FOLLOW_TAIL_LEFT = '--dsh-claude-follow-tail-left'
const FOLLOW_TAIL_BOTTOM = '--dsh-claude-follow-tail-bottom'

/**
 * The conversation's own composer card: the lowest of the cards on the page,
 * which is the one the conversation is typed into rather than the hero's.
 *
 * @param cards - the composer cards, kept current by the bus (D40).
 */
function conversationComposerCard(cards: readonly HTMLElement[]) {
  let found: HTMLElement | null = null
  let lowest = -Infinity
  for (const card of cards) {
    const box = card.getBoundingClientRect()
    if (box.width === 0 && box.height === 0) continue
    if (box.top > lowest) {
      lowest = box.top
      found = card
    }
  }
  return found
}

/**
 * The turn rail's own column — the strip its marks are drawn in, which is the
 * part that covers what it is laid over. The rail frame around it is wider than
 * the marks (contracts/dom.ts), so the scroller answers where the marks stand.
 */
function railColumnBox() {
  const rail = document.querySelector<HTMLElement>(TURN_RAIL_SELECTOR)
  if (rail === null || rail.getClientRects().length === 0) return null
  const column = rail.querySelector<HTMLElement>(TURN_RAIL_SCROLLER_SELECTOR) ?? rail
  const box = inPageBox(column.getBoundingClientRect())
  if (box.width === 0 || box.height === 0) return null
  return box
}

/**
 * The top edge of whatever the host lays in the band directly above the
 * composer card, which is where its own dock strips stand.
 *
 * The probe is the pointer's own hit test at the band's right end, and the
 * strip answers with the furthest point it reaches upward: the outermost of the
 * elements hit there, not the label drawn inside it. Anything as tall as the
 * conversation column is passed over — a strip is a shallow thing — and the
 * composer's own card and this button are the ones being placed, not obstacles.
 *
 * @param card - the conversation's composer card.
 * @param button - the host's back-to-end button, whose width places the probe.
 * @returns the strip's top edge in viewport pixels, or null when the band is empty.
 */
function stripTopAt(probeX: number, probeY: number, card: HTMLElement, button: HTMLElement) {
  let top = Infinity
  for (const element of document.elementsFromPoint(probeX, probeY)) {
    if (element === card || card.contains(element) || element.contains(card)) continue
    if (element === button || button.contains(element) || element.contains(button)) continue
    // A conversation row is the column's own content, not a strip laid over it.
    if (element.closest(`[${FLOW_KIND_ATTRIBUTE}]`) !== null) continue
    const box = element.getBoundingClientRect()
    if (box.height === 0 || box.height > FOLLOW_TAIL_STRIP_MAX_PX) continue
    if (box.top > probeY) continue
    top = Math.min(top, box.top)
  }
  return Number.isFinite(top) ? top : null
}

/**
 * The top edge of everything the host lays in the band above the composer card,
 * which is where its own dock strips stand.
 *
 * The probe is the pointer's own hit test at the band's right end, repeated up
 * the band: a hit answers with the furthest point it reaches upward, and the
 * topmost answer is where the button has to clear. Anything as tall as the
 * conversation column is passed over — a strip is a shallow thing — and the
 * composer's card and this button are the ones being placed, not obstacles.
 *
 * @param card - the conversation's composer card.
 * @param button - the host's back-to-end button, whose width places the probe.
 * @returns the topmost strip's edge in viewport pixels, or null when the band is empty.
 */
function bandStripTop(card: HTMLElement, button: HTMLElement) {
  const cardRect = card.getBoundingClientRect()
  const probeX = cardRect.right - FOLLOW_TAIL_INSET_PX - button.getBoundingClientRect().width / 2
  let top = Infinity
  // The band is walked probe by probe: a strip need not touch the card's own
  // edge — the host's dock stands a few pixels above it — so a single probe at
  // the card's top would look through the gap and see nothing.
  for (let offset = FOLLOW_TAIL_PROBE_STEP_PX / 2; offset <= FOLLOW_TAIL_STRIP_LIMIT_PX; offset += FOLLOW_TAIL_PROBE_STEP_PX) {
    const found = stripTopAt(probeX, cardRect.top - offset, card, button)
    if (found !== null && found < top) top = found
  }
  if (!Number.isFinite(top)) return null
  if (cardRect.top - top > FOLLOW_TAIL_STRIP_LIMIT_PX) return null
  return top
}

/** Where the host's back-to-end button stands this frame, as a frame's read phase found it. */
export interface FollowTailPlacement {
  button: HTMLElement
  left: string
  bottom: string
}

/**
 * The host's back-to-end button, standing above the composer's top right corner.
 *
 * The button is the host's own and renders only while its follow is off; its
 * shipped place is the conversation column's right edge, which is where the
 * mascot stands on the card. Two numbers place it, and both belong to the
 * frame's read phase (D40): the composer card's right edge, in from the card by
 * the button's own half width, and the card's top edge. The button is fixed and
 * the column moves with the sidebars and the window, so every pass places it
 * again.
 *
 * The turn rail stands in a strip of its own over the conversation, and a rail
 * on the right would lie across this corner. Its column is measured in the same
 * pass: where the two would overlap, the button stands clear of the column
 * instead of under it, and never leaves the column's own left edge.
 *
 * @param cards - the composer cards, kept current by the bus (D40).
 * @returns null while the button, the card or the scroller is not there.
 */
export function readFollowTail(cards: readonly HTMLElement[]): FollowTailPlacement | null {
  const button = findFollowTailButton()
  if (button === null) return null
  const card = conversationComposerCard(cards)
  const scroller = conversationScroller()
  if (card === null || scroller === null) return null
  // The boxes are measured in the viewport's pixels and the two properties are
  // read in the page's own, which the reader's page zoom scales
  // (shared/page-zoom.ts).
  const buttonBox = inPageBox(button.getBoundingClientRect())
  const cardBox = inPageBox(card.getBoundingClientRect())
  const scrollBox = inPageBox(scroller.getBoundingClientRect())
  const half = buttonBox.width / 2
  const floor = scrollBox.left + FOLLOW_TAIL_INSET_PX + half
  const ceiling = cardBox.right - FOLLOW_TAIL_INSET_PX - half
  /** The band the button occupies, which the rail has to reach to cover it. */
  let bandBottom = cardBox.top - FOLLOW_TAIL_AIR_PX
  // The host lays its own strips — the timeline's dock is one — in the band
  // directly above the composer card. The button climbs over the whole strip
  // rather than sit in it: the strip's controls are what it would cover.
  const strip = bandStripTop(card, button)
  if (strip !== null) bandBottom = inPagePixels(strip) - FOLLOW_TAIL_STRIP_GAP_PX
  const bandTop = bandBottom - buttonBox.height
  const rail = railColumnBox()
  let centre = ceiling
  if (rail !== null && rail.bottom > bandTop && rail.top < bandBottom) {
    const clearLeft = rail.left - FOLLOW_TAIL_RAIL_GAP_PX - half
    const coversCentre = centre + half > clearLeft && centre - half < rail.right + FOLLOW_TAIL_RAIL_GAP_PX + half
    if (coversCentre && clearLeft >= floor) centre = clearLeft
  }
  return {
    button,
    left: `${Math.round(Math.max(floor, centre))}px`,
    bottom: `${Math.round(pageViewport().height - bandBottom)}px`,
  }
}

/**
 * Put the button where a read phase measured it; the frame's write phase's half.
 *
 * @param stamp - the mark to move onto the button, or off when it is not there.
 * @param placement - what the frame measured, or null when the button is absent.
 */
export function writeFollowTail(stamp: ReturnType<typeof createStamp<HTMLElement>>, placement: FollowTailPlacement | null) {
  if (placement === null) {
    stamp.release()
    return
  }
  const { button, left, bottom } = placement
  stamp.mark(button)
  if (button.style.getPropertyValue(FOLLOW_TAIL_LEFT) !== left) button.style.setProperty(FOLLOW_TAIL_LEFT, left)
  if (button.style.getPropertyValue(FOLLOW_TAIL_BOTTOM) !== bottom) button.style.setProperty(FOLLOW_TAIL_BOTTOM, bottom)
}