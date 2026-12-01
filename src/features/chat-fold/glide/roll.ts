/** One roll: its reach, its length, and the busy window that length opens. */

import { markChatFoldBusy } from './busy'
import { foldRollDuration, foldVisibleReach } from './geometry'
import { FOLD_SHORT_SPAN_PX, foldRollKeys } from './keys'

/** Shortest roll over a short stretch: one frame lost to layout there would eat a fifth of a 160ms roll and land half way out. */
const FOLD_ROLL_SHORT_MS = 240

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