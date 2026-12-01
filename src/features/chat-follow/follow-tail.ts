import { TURN_RAIL_SCROLLER_SELECTOR, TURN_RAIL_SELECTOR } from '@dsh-chat-smooth/contracts/dom'
import { conversationScroller, findFollowTailButton } from '@dsh-chat-smooth/engine/chat-dom'
import { createStamp } from '@dsh-chat-smooth/engine/dom'
import { inPageBox, inPagePixels, pageViewport } from '../../shared/page-zoom'

/** How far above the composer's top edge the host's back-to-end button floats. */
const FOLLOW_TAIL_AIR_PX = 12
/** Gap between the button's right edge and the composer card's right edge. */
const FOLLOW_TAIL_INSET_PX = 8
/** Clearance kept beside the turn rail's own column when the two would overlap. */
const FOLLOW_TAIL_RAIL_GAP_PX = 10
/** Clearance kept under the composer's own stack, which the host extends above the card. */
const FOLLOW_TAIL_STRIP_GAP_PX = 8
/** How far above the card the composer's own stack may reach before the button keeps its place. */
const FOLLOW_TAIL_STRIP_LIMIT_PX = 200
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
 * The top edge of the composer's own stack, which the host extends above the
 * card for the controls it lays there — the timeline's dock is one.
 *
 * The stack is read off the card's ancestors, not off what happens to be drawn
 * over the band above it: a hovered tooltip, a message's action bar or a
 * timeline card passing through would otherwise pull the button up with it, and
 * the button would sit somewhere different from one frame to the next. An
 * ancestor answers only while its own box starts at most
 * FOLLOW_TAIL_STRIP_LIMIT_PX above the card, so the conversation column the
 * stack stands in ends the climb. Ancestors that draw no box of their own
 * (`display: contents`) are passed through.
 *
 * @param card - the conversation's composer card.
 * @returns the stack's top edge in viewport pixels, or null when the card stands alone.
 */
function composerStackTop(card: HTMLElement) {
  const cardTop = card.getBoundingClientRect().top
  let top = cardTop
  for (let node = card.parentElement; node !== null; node = node.parentElement) {
    const box = node.getBoundingClientRect()
    if (box.height === 0 || box.width === 0) continue
    if (cardTop - box.top > FOLLOW_TAIL_STRIP_LIMIT_PX) break
    if (box.top < top) top = box.top
  }
  return top < cardTop ? top : null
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
 * The composer's stack reaches above the card by the height of whatever the
 * host lays there, and its controls sit at the stack's own top edge; the button
 * clears the stack rather than sit in it.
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
  // directly above the composer card. The button clears the whole stack the
  // card stands in rather than sit in that band.
  const stack = composerStackTop(card)
  if (stack !== null) bandBottom = inPagePixels(stack) - FOLLOW_TAIL_STRIP_GAP_PX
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
