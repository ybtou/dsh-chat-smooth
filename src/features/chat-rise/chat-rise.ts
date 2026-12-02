import { PROCESS_GROUP_SELECTOR, PROCESS_ROW_SELECTOR } from '@dsh-chat-smooth/contracts/dom'
import { subscribeMutations } from '@dsh-chat-smooth/engine/bus'
import { keepMotionEngine } from '../../core/motion-engine'
import { motionEase, motionMs } from '../../shared/motion'

/**
 * How far a row travels on its way in. A process body's rows stand 25px apart,
 * so a quarter of that reads as lifting off the stack rather than as sliding.
 */
const RISE_LIFT_PX = 6
/**
 * The most rows one batch may bring and still count as arrivals. Past this the
 * batch is a body mounted whole — a session switch, a group opened for the first
 * time — and lifting every row of it would animate the page rather than the news.
 */
const RISE_ROWS_LIMIT = 4
const RISE_DURATION_MS = motionMs('--dsh-claude-duration-move')
const RISE_EASING = motionEase('--dsh-claude-ease-out')

/**
 * Rows the host adds to a process group that already stands rise into place.
 */
export function install(): () => void {
  return keepMotionEngine(null, () => {
    /** Rows already risen: a host that re-renders a row in place must not lift it again. */
    const risen = new WeakSet<Element>()

    const lift = (row: HTMLElement) => {
      if (risen.has(row)) return
      risen.add(row)
      row.animate(
        [
          { opacity: '0', transform: `translate3d(0, ${RISE_LIFT_PX}px, 0)` },
          { opacity: '1', transform: 'translate3d(0, 0, 0)' },
        ],
        { duration: RISE_DURATION_MS, easing: RISE_EASING, fill: 'none' },
      )
    }

    const onRecords = (records: MutationRecord[]) => {
      const mounted = new Set<Element>()
      const arrived: HTMLElement[] = []
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (!(node instanceof Element)) continue
          if (node.matches(PROCESS_GROUP_SELECTOR)) mounted.add(node)
          for (const group of node.querySelectorAll(PROCESS_GROUP_SELECTOR)) mounted.add(group)
          if (!(node instanceof HTMLElement)) continue
          if (node.matches(PROCESS_ROW_SELECTOR)) arrived.push(node)
          for (const row of node.querySelectorAll<HTMLElement>(PROCESS_ROW_SELECTOR)) arrived.push(row)
        }
      }
      if (arrived.length === 0 || arrived.length > RISE_ROWS_LIMIT) return
      for (const row of arrived) {
        const group = row.closest(PROCESS_GROUP_SELECTOR)
        if (group !== null && mounted.has(group)) continue
        lift(row)
      }
    }

    return subscribeMutations(
      document.body,
      { childList: true, subtree: true, beforePaint: true },
      onRecords,
    )
  })
}
