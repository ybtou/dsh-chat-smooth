/** One roll: its reach, its length, and the busy window that length opens. */

import { markChatFoldBusy } from './busy'
import { foldRollDuration, foldVisibleReach } from './geometry'
import { foldRollKeys } from './keys'

/** Run one roll and report the duration the busy window and the click's backstop are sized from. */
export function foldRoll(target: HTMLElement, from: number, to: number, reach = () => foldVisibleReach(target)) {
  const visible = reach()
  const duration = foldRollDuration(visible)
  markChatFoldBusy(duration)
  const roll = target.animate(foldRollKeys(target, from, to, visible), { duration, easing: 'linear', fill: 'both' })
  return { roll, duration }
}