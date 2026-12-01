import { requestFrame } from '@dsh-chat-smooth/engine/frame'
import { CHAT_ROLLING_ATTR } from '../../constants'
import { CONVERSATION_SCROLL_SELECTOR, DISCLOSURE_HEADER_SELECTOR, DISCLOSURE_ROW_SELECTOR, FOLD_TOGGLE_SELECTOR, FOLLOW_THRESHOLD_PX, PROCESS_BODY_SELECTOR } from '@dsh-chat-smooth/contracts/dom'
import { handBackFollow, readerMovedSince } from '@dsh-chat-smooth/engine/scroll-owner'
import { motionEase, motionMs } from '../../shared/motion'
import { inPagePixels } from '../../shared/page-zoom'

/** The stretch a roll without an animation is counted with; a running roll is counted with its own duration. */
export const FOLD_ROLL_MS = motionMs('--dsh-claude-duration-move')
/** Speed the visible stretch travels at: the duration follows the distance covered, not a fixed figure. */
export const FOLD_ROLL_PX_PER_MS = 1.2
/** Shortest roll: below this a small fold reads as a snap. */
export const FOLD_ROLL_MIN_MS = 160
/** Longest roll: past this the press feels stuck. */
export const FOLD_ROLL_MAX_MS = 320
/** Share of the duration the offscreen stretch is squeezed into: nobody watches it move. */
export const FOLD_OFFSCREEN_SHARE = 0.1
/** Below this stretch a roll carries too few frames for the glide curve: its first fifth covers half the distance. */
export const FOLD_SHORT_SPAN_PX = 64
/** Shortest roll the glide curve may start: a lost frame is 33ms, and under this length that is more than a tenth of the roll. */
export const FOLD_GLIDE_MIN_MS = 280
/** A frame that arrives later than this is a stall: the press's own layout is still running and a roll started in it would paint mid-stretch. */
export const FOLD_STEADY_GAP_MS = 24
/** Frames a roll waits at most for a steady one before starting anyway. */
export const FOLD_STEADY_WAIT_FRAMES = 2
/** Shortest roll over a short stretch: one frame lost to layout there would eat a fifth of a 160ms roll and land half way out. */
export const FOLD_ROLL_SHORT_MS = 240
/** An intent older than this is no longer trustworthy (no layout change followed, or it came from elsewhere). */
export const FOLD_INTENT_TTL_MS = 500
export { FOLD_SKIPPED_CONTROL_SELECTOR, FOLD_TOGGLE_SELECTOR } from '@dsh-chat-smooth/contracts/dom'
/** Popup controls (menus, dialogs, lists): they open no folding body, so the whole module skips them. */
export const FOLD_POPUP_SELECTOR = '[aria-haspopup]'
/** How many frames to wait at most for React to take the collapse before the shutdown animation is withdrawn. */
export const FOLD_SHUT_CONFIRM_FRAMES = 3
/** After the door lands, "the position belongs to the animation" is counted this much longer, so the settle frame does not meet the follow guard. */
export const FOLD_BUSY_GRACE_MS = 50
/** Until when the position belongs to the animation. */
export let chatFoldBusyUntil = 0

/** Host follow waits while height animation owns the scroll position. */
export function isChatFoldBusy() {
  return performance.now() < chatFoldBusyUntil
}

/** Reserve the stretch this roll takes, so the follow stands down for exactly as long as the door moves. */
export function markChatFoldBusy(duration: number) {
  chatFoldBusyUntil = performance.now() + duration + FOLD_BUSY_GRACE_MS
}

/**
 * Measure visible travel through every clipping ancestor so tall content does not animate at full-height speed.
 *
 * An opening body is the exception: the ancestors it is clipped by are the boxes
 * the roll is about to grow (a disclosure row's family is still one header high,
 * so it clips the whole body away), and reading them would hand the roll a
 * visible reach of a few pixels — the first tenth of the movement would then take
 * nine tenths of the duration, and the rest would snap. The viewport is the only
 * boundary that is true before the host has laid the body out.
 */
export function foldVisibleReach(element: Element, clipAncestors = true) {
  const rect = element.getBoundingClientRect()
  let bottom = Math.min(rect.bottom, window.innerHeight)
  // Every clipping ancestor can narrow the visible range further, so the
  // whole chain is walked; an ancestor whose overflow is visible clips
  // nothing and is skipped. getComputedStyle is not wasted here — the element
  // has just been inserted, and its styles have to be resolved anyway.
  for (let ancestor = clipAncestors ? element.parentElement : null; ancestor !== null; ancestor = ancestor.parentElement) {
    const style = window.getComputedStyle(ancestor)
    if (style.overflowX === 'visible' && style.overflowY === 'visible') continue
    bottom = Math.min(bottom, ancestor.getBoundingClientRect().bottom)
  }
  return inPagePixels(Math.max(0, Math.min(rect.height, bottom - rect.top)))
}

/** How long the visible stretch of this roll takes: a distance, at the speed an eye follows. */
export function foldRollDuration(visible: number) {
  const span = visible / FOLD_ROLL_PX_PER_MS
  return Math.round(Math.max(FOLD_ROLL_MIN_MS, Math.min(FOLD_ROLL_MAX_MS, span)))
}

/** The target's own vertical padding: a border-box height cannot take it away, so the roll animates it too. */
function foldOwnPadding(target: HTMLElement) {
  const style = window.getComputedStyle(target)
  const top = Number.parseFloat(style.paddingTop)
  const bottom = Number.parseFloat(style.paddingBottom)
  return { top: Number.isFinite(top) ? top : 0, bottom: Number.isFinite(bottom) ? bottom : 0 }
}

const round2 = (value: number) => Math.round(value * 100) / 100

/* One roll's keyframes. The stretch that sits outside the viewport is squeezed into the first
   (closing) or last (opening) tenth, so the visible stretch gets the whole curve for itself. Each
   segment carries its own easing and the animation stays linear: two curves over one movement read
   as a stall near the end. A collapse to zero height also gives up the target's own padding —
   otherwise four pixels of it survive the animation and leave only when React unmounts, which looks
   like the fold stopping short, waiting, and moving once more. */
export function foldRollKeys(target: HTMLElement, from: number, to: number, visible: number, duration: number): Keyframe[] {
  // The first frame that paints is not the frame the roll was created in: the host's layout
  // after the press costs one frame (about 33ms), and the timeline runs through it. The glide
  // curve puts half the distance into its first fifth, so a roll short enough for that frame to
  // be a fifth of it opens half way out and reads as no opening at all. The roll curve starts
  // gently; it is only worth its slower start while a lost frame stays a small share.
  const glide = motionEase(duration < FOLD_GLIDE_MIN_MS ? '--dsh-claude-ease-roll' : '--dsh-claude-ease-glide')
  // A border-box height cannot take the padding away, so the roll animates it in both
  // directions: a body that opens from nothing keeps its whole padding on the first frame
  // otherwise, and the opening starts from that height instead of from nothing.
  const padding = to <= 0.5 || from <= 0.5 ? foldOwnPadding(target) : null
  const span = to - from
  // Where the visible stretch begins: the height at which the part still on
  // screen starts to give way. Content below the fold disappears first, and the
  // visible reach is measured from the element's own top.
  const travel = to > from
    ? Math.min(to, Math.max(from, visible))
    : Math.max(to, Math.min(from, visible))
  const keys: Keyframe[] = []
  const push = (height: number, offset: number | null, easing?: string) => {
    const frame: Keyframe = { height: `${round2(height)}px` }
    if (padding !== null && span !== 0) {
      const progress = (height - from) / span
      const share = to <= 0.5 ? 1 - progress : progress
      frame.paddingTop = `${round2(padding.top * share)}px`
      frame.paddingBottom = `${round2(padding.bottom * share)}px`
    }
    if (offset !== null) frame.offset = offset
    if (easing !== undefined) frame.easing = easing
    keys.push(frame)
  }
  if (Math.abs(travel - from) < 0.5 || Math.abs(travel - to) < 0.5) {
    push(from, 0, glide)
    push(to, 1)
    return keys
  }
  if (to < from) {
    push(from, 0, 'linear')
    push(travel, FOLD_OFFSCREEN_SHARE, glide)
  } else {
    push(from, 0, glide)
    push(travel, 1 - FOLD_OFFSCREEN_SHARE, 'linear')
  }
  push(to, 1)
  return keys
}

/**
 * Whether the host owns this element's height: a body it ceilings (a capped
 * process body, a message fold) is laid out to that ceiling, and rolling it to
 * its content height would end at a height the host changes straight after —
 * the stretch between the two readings is the blank the reader sees, and the
 * correction that follows is the jump.
 *
 * The test is the height the element is laid out at, not the content it holds:
 * a body that already sits at its ceiling (a disclosure row with a scrollable
 * 141px box inside a 798px body of text) ends a roll to that height exactly
 * where the host keeps it, while the frame the host has not yet applied its
 * ceiling to is the one a roll must leave alone.
 */
export function foldHeightCapped(target: HTMLElement) {
  const ceiling = Number.parseFloat(window.getComputedStyle(target).maxHeight)
  if (!Number.isFinite(ceiling)) return false
  return target.getBoundingClientRect().height > ceiling + 0.5
}

/** Run one roll and report the duration the busy window and the click's backstop are sized from. */
export function foldRoll(target: HTMLElement, from: number, to: number, reach = () => foldVisibleReach(target)) {
  const visible = reach()
  // A short stretch keeps the length a distance at normal speed would give it only if the
  // frames arrive on time; one row of a process group travels 33px, and a single stalled
  // frame on the way out would then be a visible share of the whole movement.
  const duration = Math.max(foldRollDuration(visible), Math.abs(to - from) < FOLD_SHORT_SPAN_PX ? FOLD_ROLL_SHORT_MS : 0)
  markChatFoldBusy(duration)
  const roll = target.animate(foldRollKeys(target, from, to, visible, duration), { duration, easing: 'linear', fill: 'both' })
  return { roll, duration }
}
/**
 * The fold control a press on `target` works: a DisclosureRow, or any other
 * button carrying aria-expanded (a process group's header among them).
 */
export function foldControlAt(target: Element) {
  const disclosure = target.closest<HTMLElement>(DISCLOSURE_ROW_SELECTOR)
  return disclosure !== null ? disclosure : target.closest<HTMLElement>(FOLD_TOGGLE_SELECTOR)
}

/* Prefer aria-controls; useId values can contain colons. Without it, support both the sibling-body
   and wrapped-header host shapes. Process headers are handled separately because they animate the root. */
export function foldExpandedBody(control: Element) {
  const controls = control.getAttribute('aria-controls')
  if (controls !== null) {
    const target = document.getElementById(controls)
    return target instanceof HTMLElement ? target : null
  }
  const wrapper = control.parentElement
  const header = wrapper !== null && control.matches(DISCLOSURE_ROW_SELECTOR) && wrapper.matches(DISCLOSURE_HEADER_SELECTOR) ? wrapper : control
  const family = header.parentElement
  const last = family === null ? null : family.lastElementChild
  if (!(last instanceof HTMLElement) || last === header) return null
  if (!last.contains(header)) return last
  const inner = last.lastElementChild
  return inner instanceof HTMLElement && inner !== control ? inner : null
}

/** Only ProcessGroupHeader uses aria-controls for the group body; member rows must not match via closest(). */
export function foldProcessBody(control: Element) {
  const controls = control.getAttribute('aria-controls')
  if (controls === null) return null
  const target = document.getElementById(controls)
  return target instanceof HTMLElement && target.matches(PROCESS_BODY_SELECTOR) ? target : null
}

/**
 * Whether the reader is at the session's end right now.
 */
export function foldControlAtBottom(control: Element) {
  const scroller = control.closest(CONVERSATION_SCROLL_SELECTOR)
  // No scroller in reach counts as "not at the bottom".
  if (scroller === null) return false
  return scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight <= FOLLOW_THRESHOLD_PX
}

/** Record reader scroll events during the fold; composer input events do not count as scrolling. */
export function foldWatchReader(atBottom: boolean) {
  const since = performance.now()
  return { atBottom, moved: () => readerMovedSince(since) }
}

/** One fold's settle credentials (foldWatchReader). */
export type FoldWatch = ReturnType<typeof foldWatchReader>

/** Hand follow back only when the reader started at the bottom and has not scrolled since. */
export function foldHandBackFollow(watch: FoldWatch) {
  if (!watch.atBottom) return
  // He took the scroll over himself in between: the hand-back is void.
  handBackFollow({ stillWanted: () => !watch.moved() })
}

/** Wait for the actual animation when present because stalls extend it; otherwise use the duration. */
export function foldSettleAfter(watch: FoldWatch, roll?: Animation | null) {
  if (roll === null || roll === undefined) {
    const timer = window.setTimeout(() => {
      foldHandBackFollow(watch)
    }, FOLD_ROLL_MS)
    return () => { window.clearTimeout(timer) }
  }
  // A settle an ended generation should not make is dropped rather than left:
  // the hand-back walks the position and presses the host's own button.
  let stopped = false
  const settle = () => {
    if (stopped) return
    foldHandBackFollow(watch)
  }
  roll.finished.then(settle, settle)
  return () => { stopped = true }
}

/* WAAPI advances through a main-thread stall that paints nothing, so the stretch the roll reserved can
   run out while the door is still moving. The window is extended for as long as the roll reports
   running; its clock is never touched — winding it back turns a frame that was merely late into a
   visible stop and restart. */
export function foldKeepBusy(roll: Animation) {
  /** Set by the returned stop: the look in flight does not book another. */
  let stopped = false
  /** Cancels the frame the next look waits on. */
  let cancelLook: (() => void) | null = null
  const look = () => {
    cancelLook = null
    if (stopped || roll.playState !== 'running') return
    chatFoldBusyUntil = Math.max(chatFoldBusyUntil, performance.now() + FOLD_BUSY_GRACE_MS)
    cancelLook = requestFrame({ write: look })
  }
  cancelLook = requestFrame({ write: look })
  return () => {
    stopped = true
    if (cancelLook !== null) cancelLook()
    cancelLook = null
  }
}

/** fill:forwards pins the final height; wait for React's collapse before cancelling to avoid a full-height jump. */
export function foldConfirmCollapsed(settled: () => boolean, done: () => void) {
  /** Set by the returned stop: the frames in flight do not press on. */
  let stopped = false
  /** Cancels the frame the next look waits on. */
  let cancelLook: (() => void) | null = null
  let tries = 0
  const step = () => {
    cancelLook = null
    if (stopped) return
    if (settled() || tries >= FOLD_SHUT_CONFIRM_FRAMES) {
      done()
      return
    }
    tries += 1
    cancelLook = requestFrame({ write: step })
  }
  step()
  return () => {
    stopped = true
    if (cancelLook !== null) cancelLook()
    cancelLook = null
  }
}

/** Return prior inline styles and mark with the clip setup so either direction restores all of them. */
export function foldBeginHeightClip(target: HTMLElement) {
  const previousOverflow = target.style.overflow
  const previousBoxSizing = target.style.boxSizing
  target.style.overflow = 'hidden'
  target.style.boxSizing = 'border-box'
  target.setAttribute(CHAT_ROLLING_ATTR, '')
  return () => {
    target.style.overflow = previousOverflow
    target.style.boxSizing = previousBoxSizing
    target.removeAttribute(CHAT_ROLLING_ATTR)
  }
}
