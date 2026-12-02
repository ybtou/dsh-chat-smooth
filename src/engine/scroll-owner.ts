import { subscribeMutations } from './bus'
import { conversationSession, observeSession } from './host'
import { skin } from './skin'
import { CONVERSATION_SCROLL_SELECTOR, FOLLOW_THRESHOLD_PX, PROCESS_BODY_SELECTOR } from '@dsh-chat-smooth/contracts/dom'
import { conversationScroller, isScrollbarStrip } from './chat-dom'
import { SCROLL_EASE_LEAD_PX, stopAllScrollEases } from './scroll-ease'
import { createFollowHandBack } from './scroll/handback'
import { INTENT_TYPES, MOVING_INTENT_TYPES, TOUCH_END_TYPES, answersFollowTail, contactY, intentReaches, intentTowardEnd, isReaderScrollIntent, isTouchEvent } from './scroll/intent-shape'
import { forgetSubmission, noteBodyChanges } from './scroll/submission'
import { createScrollWriter } from './scroll/write'

/**
 * The chat area's scroll positions have one writer (D40): features ask, this module decides on the spring of scroll-ease.ts. Sources rank jump > fold > reader > composer > follow > process; a request below the ease running is refused, and composer, follow and process are refused while the reader holds the container. The reader source is his own position held under a stream's growth.
 * While content streams nothing here writes: the host's follow pins the end, and the follow feature slides what the pin pushed up (D95). The reader's own wheel stays the browser's and is only recorded (noteIntent), so the following sources stand down; the scroller above a held container carries skin().readerHold for the waiting line's pin.
 */

export { SCROLL_EASE_LEAD_PX }

export type { ScrollSource } from './scroll/source'
export { submissionHolds } from './scroll/submission'

/** How close to a process body's end the reader has to come for his hold on it to end. */
const PROCESS_RELEASE_THRESHOLD_PX = 4

/** The containers the reader holds: an intent was seen there and he has not come back to the end. A Set, so leaving the owner can take every mark off again. */
const held = new Set<Element>()
/** The position the reader chose on each held container; host writes to the tail never replace it. */
const readerPositions = new WeakMap<Element, number>()
/** Increments when a held container's position changes away from its tail. */
const readerRevisions = new WeakMap<Element, number>()
let nextReaderRevision = 1
/** The scroll range (scrollHeight - clientHeight) when readerPositions was last recorded, to tell a host growth pin from reader travel. */
const readerFloors = new WeakMap<Element, number>()
/** The held containers the reader has since moved toward the end of: his own way back to it. */
const heldTowardEnd = new WeakSet<Element>()
/** The conversation scrollers carrying the hold mark, so leaving the owner can take every one off again. */
const markedScrollers = new Set<Element>()
/** When the reader last made a moving intent, for movedSince. */
let lastMovingIntentAt = 0
/** The vertical reading the current touch drag last reported: touchstart's reading is its origin, and each touchmove's travel aims the hold. */
let touchContactY: number | null = null
/** The container whose scrollbar strip is currently pressed; direction follows actual scroll travel until release. */
let scrollbarDrag: Element | null = null

/** How many features use the owner; its listeners live while one does. */
let members = 0
/** Bumped when the owner's listeners go: work begun by one installation ends with it. */
let ownerGeneration = 0
let stopSubmissionWatch: (() => void) | null = null
let stopSessionWatch: (() => void) | null = null

/**
 * Drop the containers the page took away. A detached container never sends the
 * scroll that ends its hold, so an entry left in `held` would keep the whole
 * transcript under it reachable: a session switch replaces the conversation
 * subtree, and the holds taken on the old one are finished there.
 */
function forgetDetached() {
  for (const container of [...held]) {
    if (container.isConnected) continue
    held.delete(container)
    readerPositions.delete(container)
    readerRevisions.delete(container)
    readerFloors.delete(container)
    heldTowardEnd.delete(container)
  }
  for (const scroller of [...markedScrollers]) {
    if (scroller.isConnected) continue
    scroller.removeAttribute(skin().readerHold)
    markedScrollers.delete(scroller)
  }
}

/** Publish the hold on the container's conversation scroller, where the waiting line's pin hangs (chat-wait.css); a flip there invalidates the conversation's subtree rather than the document (D9). A held container with no conversation scroller above it marks nothing. */
function syncHoldMark(container: Element) {
  forgetDetached()
  const scroller = container.closest(CONVERSATION_SCROLL_SELECTOR)
  if (scroller === null) return
  let anyHeld = false
  for (const candidate of held) {
    if (candidate === scroller || scroller.contains(candidate)) {
      anyHeld = true
      break
    }
  }
  if (anyHeld) {
    scroller.setAttribute(skin().readerHold, '')
    markedScrollers.add(scroller)
    return
  }
  scroller.removeAttribute(skin().readerHold)
  markedScrollers.delete(scroller)
}

/** Put a container's hold down or take it up with the mark the page reads (the waiting line's pin, chat-wait.css); every change of `held` goes through here, so the two cannot disagree. */
function floorOf(container: Element) {
  return Math.max(0, container.scrollHeight - container.clientHeight)
}

function setHeld(container: Element, holding: boolean) {
  if (holding === held.has(container)) return
  if (holding) {
    held.add(container)
    readerPositions.set(container, container.scrollTop)
    readerRevisions.set(container, nextReaderRevision)
    nextReaderRevision += 1
    readerFloors.set(container, floorOf(container))
  } else {
    held.delete(container)
    readerPositions.delete(container)
    readerRevisions.delete(container)
    readerFloors.delete(container)
    heldTowardEnd.delete(container)
  }
  syncHoldMark(container)
}

/** The reader's chosen position, or null while that container is not held. */
export function readerScrollPosition(container: Element): number | null {
  return readerPositions.get(container) ?? null
}

/** The held position's revision: a growth consumer can tell new travel from an old record. */
export function readerScrollRevision(container: Element): number {
  return readerRevisions.get(container) ?? 0
}

/**
 * Whether the reader holds this container: he made an intent there and has not come back within its end's threshold since. A position at the end does not end the hold, because the host's follow keeps writing it there; only his own move toward the end does (heldTowardEnd).
 */
/**
 * Whether a tail reading on the container came from the host pinning new growth
 * rather than the reader travelling to the end: the floor grew while the
 * reader's last recorded position still sat beyond the release band.
 */
function isHostGrowthPin(container: Element, floor: number, threshold: number) {
  if (scrollbarDrag === container || floor - container.scrollTop > 0.5) return false
  const prevTop = readerPositions.get(container)
  const prevFloor = readerFloors.get(container)
  return prevTop !== undefined
    && prevFloor !== undefined
    && floor > prevFloor + 0.5
    && prevFloor - prevTop > threshold
}

export function readerHolds(container: Element) {
  if (!held.has(container)) return false
  // Only a move toward the end can end a hold, so a hold without one is
  // answered without reading the position: every following source asks on
  // every frame it runs, and a reading taken after the host's writes is a
  // layout pass over the whole page (D9).
  if (!heldTowardEnd.has(container)) return true
  const threshold = container.matches(PROCESS_BODY_SELECTOR) ? PROCESS_RELEASE_THRESHOLD_PX : FOLLOW_THRESHOLD_PX
  const floor = floorOf(container)
  if (floor - container.scrollTop > threshold) return true
  if (isHostGrowthPin(container, floor, threshold)) {
    heldTowardEnd.delete(container)
    readerFloors.set(container, floor)
    return true
  }
  setHeld(container, false)
  return false
}

/** End the reader's hold on a container that no longer shows its own position (a folded body). */
export function releaseReader(container: Element) {
  setHeld(container, false)
}

/**
 * Settle a hold the reader's drag has carried back to the end, and hand the conversation's follow back with it: the end of a drag sends no scroll of its own, and the host's follow then comes back only from a scroll landing at the end or from its back-to-end button.
 */
function releaseAtTail(container: Element) {
  if (readerHolds(container)) return
  if (!container.matches(CONVERSATION_SCROLL_SELECTOR)) return
  // The hand-back in flight gives up where the reader takes the container
  // again, and where the owner has been left: it outlives the frame it began in.
  const generation = ownerGeneration
  handBackFollow({ stillWanted: () => generation === ownerGeneration && !held.has(container) })
}

/**
 * Take the reader's hold on a container without an intent event: a jump to a turn he picked is him choosing where to read, so the following sources stand down until his move toward the end or a position already at the end ends it.
 * @param container - the container the reader is now reading.
 */
export function holdReader(container: Element) {
  heldTowardEnd.delete(container)
  setHeld(container, true)
}

/** Whether the reader made a moving intent anywhere after `since` (a performance.now() reading). */
export function readerMovedSince(since: number) {
  return lastMovingIntentAt > since
}

/** Per session: the id last claimed; observeSession releases its holds on a switch (D91). */
let sessionId: string | null = null

/** Per-session holds, gestures and submission pauses end even while old DOM stays mounted (D91). */
function releaseSession() {
  ownerGeneration += 1
  forgetSubmission()
  touchContactY = null
  stopAllScrollEases()
  for (const container of held) {
    readerPositions.delete(container)
    readerRevisions.delete(container)
    readerFloors.delete(container)
    heldTowardEnd.delete(container)
  }
  held.clear()
  if (scrollbarDrag !== null) endScrollbarDrag()
  for (const scroller of markedScrollers) scroller.removeAttribute(skin().readerHold)
  markedScrollers.clear()
}

/**
 * Note which conversation the owner is working in, and drop what belonged to the previous one: the submission hold is armed by the rows a conversation renders, so left standing it would hold the stream slide down over the history the new conversation opens.
 */
function claimConversation() {
  const next = conversationSession()
  if (next === sessionId) return
  sessionId = next
  releaseSession()
}

function noteIntent(event: Event) {
  const target = event.target
  // A press or tap on the host's back-to-end button is the reader's own move
  // toward the end, and it ends the hold here rather than at the arrival: the
  // host's jump is the write that brings the position to the end, and growth
  // landing between the press and that jump reads to noteScroll as the host
  // pinning the end, which keeps a hold alive and lets the follow feature put the
  // held position back on the next growth (holdGrowth, features/chat-follow). A
  // tap's touchstart would otherwise take a hold of its own.
  if (answersFollowTail(event, target)) {
    const scroller = conversationScroller()
    if (scroller !== null) releaseReader(scroller)
    return
  }
  if (!isReaderScrollIntent(event)) return
  const moving = MOVING_INTENT_TYPES.has(event.type)
  if (moving) lastMovingIntentAt = performance.now()
  // The finger left the screen: the drag it ends is aimed already, so this
  // settles holds and takes no new one. Read before the branches below, which
  // would otherwise hold a reader who is leaving.
  if (TOUCH_END_TYPES.has(event.type)) {
    touchContactY = null
    for (const container of [...held]) releaseAtTail(container)
    return
  }
  // Direction follows the gesture itself: wheel delta, scroll key polarity, or
  // actual scroll travel under a scrollbar drag. Upward keys, beforematch and
  // scrollbar presses start aimed away so the first scroll step never drops the hold.
  let towardEnd = intentTowardEnd(event)

  let touchAim: boolean | null = null
  if (isTouchEvent(event)) {
    const y = contactY(event)
    if (event.type === 'touchstart') {
      touchContactY = y
      towardEnd = false
    } else if (y !== null) {
      if (touchContactY !== null && y !== touchContactY) touchAim = y < touchContactY
      touchContactY = y
    }
  }
  const isScrollPointer = (container: Element) =>
    event.type !== 'pointerdown'
    || (event instanceof PointerEvent && (isScrollbarStrip(container, event, target) || event.button === 1))

  if (event.type !== 'touchmove') {
    const scroller = conversationScroller()
    claimConversation()
    if (scroller !== null && intentReaches(scroller, event) && isScrollPointer(scroller) && scroller.scrollHeight - scroller.clientHeight > 0) {
      if (event.type === 'pointerdown') beginScrollbarDrag(scroller)
      if (moving) {
        if (towardEnd) {
          heldTowardEnd.add(scroller)
          readerFloors.set(scroller, floorOf(scroller))
        } else {
          heldTowardEnd.delete(scroller)
        }
      }
      setHeld(scroller, true)
    }
  } else if (touchAim !== null) {
    const scroller = conversationScroller()
    claimConversation()
    if (scroller !== null && held.has(scroller)) {
      if (touchAim) heldTowardEnd.add(scroller)
      else heldTowardEnd.delete(scroller)
    }
  }
  if (event.type === 'beforematch') return
  if (!(target instanceof Element)) return
  const body = target.closest(PROCESS_BODY_SELECTOR)
  if (body === null) return
  if (!isScrollPointer(body)) return
  if (event.type === 'keydown' && event.defaultPrevented) return
  if (event.type === 'pointerdown') beginScrollbarDrag(body)
  if (moving) {
    if (towardEnd) {
      heldTowardEnd.add(body)
      readerFloors.set(body, floorOf(body))
    } else {
      heldTowardEnd.delete(body)
    }
  } else if (touchAim !== null && held.has(body)) {
    if (touchAim) heldTowardEnd.add(body)
    else heldTowardEnd.delete(body)
  }
  setHeld(body, true)
}

function endScrollbarDrag() {
  const dragged = scrollbarDrag
  scrollbarDrag = null
  document.removeEventListener('pointerup', endScrollbarDrag, true)
  document.removeEventListener('pointercancel', endScrollbarDrag, true)
  window.removeEventListener('blur', endScrollbarDrag)
  if (dragged !== null && held.has(dragged)) releaseAtTail(dragged)
}

function beginScrollbarDrag(container: Element) {
  scrollbarDrag = container
  document.addEventListener('pointerup', endScrollbarDrag, true)
  document.addEventListener('pointercancel', endScrollbarDrag, true)
  window.addEventListener('blur', endScrollbarDrag)
}

/** Release a held container as it comes back to its end, before growth can move the end away again, and hand a released conversation back to the host's follow. */
function noteScroll(event: Event) {
  const target = event.target
  if (!(target instanceof Element) || !held.has(target)) return
  const floor = floorOf(target)
  const prevTop = readerPositions.get(target)
  if (scrollbarDrag === target && prevTop !== undefined) {
    if (target.scrollTop > prevTop + 0.5) heldTowardEnd.add(target)
    else if (target.scrollTop < prevTop - 0.5) heldTowardEnd.delete(target)
  }
  const threshold = target.matches(PROCESS_BODY_SELECTOR) ? PROCESS_RELEASE_THRESHOLD_PX : FOLLOW_THRESHOLD_PX
  const hostGrowthPin = isHostGrowthPin(target, floor, threshold)
  if (floor - target.scrollTop > 0.5) {
    if (prevTop !== target.scrollTop) {
      readerRevisions.set(target, nextReaderRevision)
      nextReaderRevision += 1
    }
    readerPositions.set(target, target.scrollTop)
    readerFloors.set(target, floor)
  }
  if (!hostGrowthPin) releaseAtTail(target)
}

/**
 * Use the owner while a feature is installed: its intent, scroll and
 * submission watches live while any feature does.
 * @returns leave.
 */
export function joinScrollOwner() {
  members += 1
  if (members === 1) {
    sessionId = conversationSession()
    stopSessionWatch = observeSession(() => claimConversation())
    for (const type of INTENT_TYPES) document.addEventListener(type, noteIntent, { capture: true, passive: true })
    window.addEventListener('scroll', noteScroll, { capture: true, passive: true })
    stopSubmissionWatch = subscribeMutations(document.body, { childList: true, subtree: true }, noteBodyChanges)
  }
  let left = false
  return () => {
    if (left) return
    left = true
    members -= 1
    if (members > 0) return
    for (const type of INTENT_TYPES) document.removeEventListener(type, noteIntent, true)
    window.removeEventListener('scroll', noteScroll, true)
    if (stopSubmissionWatch !== null) stopSubmissionWatch()
    stopSubmissionWatch = null
    stopSessionWatch?.()
    stopSessionWatch = null
    releaseSession()
    sessionId = null
  }
}

/**
 * The chat area's one writer: features ask here, and it decides from the source
 * ranks of scroll/source.ts and the spring of scroll-ease.ts. The ease running on
 * each container is its private WeakMap, so a spring that arrives on its own never
 * asks again and no container is held past the page.
 */
const writer = createScrollWriter({ readerHolds, claimConversation })

/** Put a container's position down now; false when a higher-ranked source holds it. */
export const writeScroll = writer.writeScroll
/** Walk a container's position toward a destination on the spring, replacing the ease running there. */
export const easeScrollFor = writer.easeScrollFor
/** Walk a container's position to its end, wherever the end goes. */
export const easeScrollToEndFor = writer.easeScrollToEndFor
/** End the ease running on a container, when it serves `source` (or whichever source, without one). */
export const stopScrollFor = writer.stopScrollFor

/** Stand the host's follow back up; a hand-back begun in an owner installation ends with it (scroll/handback.ts). */
export const handBackFollow = createFollowHandBack(() => ownerGeneration)

