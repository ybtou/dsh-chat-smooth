import { CHAT_FLOW_SELECTOR, FLOW_KIND_ATTRIBUTE, INBOX_ADMITTING_SELECTOR, MESSAGE_BUBBLE_SELECTOR, PENDING_STEERING_SELECTOR, STEERING_ROW_KIND, SUBMISSION_ECHO_SELECTOR, USER_ROW_KIND } from '@dsh-smooth-chat/contracts/dom'
import { colorAlpha } from './colour'
export { colorAlpha }
export { colorParts } from './colour'
import { cacheFirstMatch, findConversationScroller } from './host-seats'

/** Chat DOM helpers over host-owned literals (D3); skin-owned marks remain with their features. */
/** The keys that scroll the viewport; the same set the host reads. */
export const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '])

/** The host scroller, shared with `host-seats.ts` so every caller reads one cache (D9, D40). */
export const conversationScroller = findConversationScroller

/** Cache the column through the shared seat watch so a replaced or earlier-mounted column invalidates it and teardown resets it. */
const columnSeat = cacheFirstMatch<HTMLElement>(CHAT_FLOW_SELECTOR)

export function conversationColumn() {
  return columnSeat()
}

/**
 * Detect the classic scrollbar by event target and `clientWidth` geometry.
 * Overlay scrollbars occupy no strip and therefore return false.
 */
export function isScrollbarStrip(container: Element, event: PointerEvent, target: EventTarget | null) {
  if (target !== container) return false
  const box = container.getBoundingClientRect()
  return event.clientX >= box.left + container.clientWidth
}

/** Host follow-off button sits beside the column's grandparent frame; return null if that shape is absent. */
export function findFollowTailButton() {
  const root = (() => {
    const column = conversationColumn()
    if (column === null || column.parentElement === null) return null
    return column.parentElement.parentElement
  })()
  if (root === null || root.nextElementSibling === null) return null
  return root.nextElementSibling.querySelector('button')
}

/** One flow row of a given kind. */
const flowKind = (kind: string) => `[${FLOW_KIND_ATTRIBUTE}="${kind}"]`
/** Settled and optimistic echo rows carry marks at different depths and need separate selectors. */
export const USER_ROW_SELECTOR = flowKind(USER_ROW_KIND)
export const SUBMISSION_ROW_SELECTOR = `${USER_ROW_SELECTOR}, ${SUBMISSION_ECHO_SELECTOR}`
/** Both faces inside the chat column, asked in one query: a settled reader row, or the echo standing in for it. */
export const CHAT_ROW_SELECTOR = `${CHAT_FLOW_SELECTOR} ${SUBMISSION_ROW_SELECTOR}`
/** The bubble an admitting inbox message stands as while the turn takes it in (DSH 0.4.1-alpha.1). */
const CHAT_INBOX_ADMITTING_SELECTOR = `${CHAT_FLOW_SELECTOR} ${INBOX_ADMITTING_SELECTOR}`
/** Every row the message fold reads: settled user rows, steering messages in both shapes, admitting inbox messages, and the submission echo. */
export const CHAT_READER_MESSAGE_ROW_SELECTOR = `${CHAT_ROW_SELECTOR}, ${CHAT_FLOW_SELECTOR} [${FLOW_KIND_ATTRIBUTE}="${STEERING_ROW_KIND}"], ${CHAT_FLOW_SELECTOR} ${PENDING_STEERING_SELECTOR}, ${CHAT_INBOX_ADMITTING_SELECTOR}, ${SUBMISSION_ECHO_SELECTOR}`

/**
 * The painted bubble of a reader's row.
 *
 * The host marks the bubble itself; without that mark, breadth-first descent
 * finds the first painted element. A fixed depth is unsafe: the echo and the
 * settled row differ by a wrapper.
 */
export function userBubble(row: Element) {
  const marked = row.querySelector<HTMLElement>(MESSAGE_BUBBLE_SELECTOR)
  if (marked !== null) return marked
  const queue = Array.from(row.children)
  while (queue.length > 0) {
    const node = queue.shift()
    if (node === undefined) break
    if (node instanceof HTMLElement && colorAlpha(window.getComputedStyle(node).backgroundColor) > 0) return node
    for (const child of node.children) queue.push(child)
  }
  return null
}
