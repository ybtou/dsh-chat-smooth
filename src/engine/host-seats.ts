/**
 * The host's element seats: every query the skin makes for a host element, each
 * resolved once and kept while it stays the document's first match (D40).
 *
 * The shared body watch is what lets an absent seat be retried once per mutation
 * batch: one subscription serves every seat, and closeHostSeats drops it with the
 * skin generation that opened it.
 */

import { CHAT_TURN_ATTRIBUTE, COMPOSER_CARD_SELECTOR,COMPOSER_VARIANT_ATTRIBUTE,CONVERSATION_SCROLL_SELECTOR, CONVERSATION_SESSION_ATTRIBUTE, CONVERSATION_SESSION_SELECTOR,MODEL_SLOT_SELECTOR,PHASE_ATTRIBUTE, PROCESS_GROUP_SELECTOR,TURN_PROCESS_ANSWER_SELECTOR } from '@dsh-chat-smooth/contracts/dom'
import { observeMatches, subscribeMutations } from './bus'
import { closestFrom } from './dom'
/** A batch-scoped flow index: one group query and one answer query per container (D3, D40).
 * The caller drops this reader when its mutation batch or frame ends.
 */
export function createProcessTurnReader() {
  const flows = new Map<Element, { groups: Map<string, Element[]>, answered: Set<string> }>()
  return (flow: Element) => {
    let state = flows.get(flow)
    if (state !== undefined) return state
    const groups = new Map<string, Element[]>()
    for (const group of flow.querySelectorAll(PROCESS_GROUP_SELECTOR)) {
      const turn = group.getAttribute(CHAT_TURN_ATTRIBUTE) ?? ''
      const members = groups.get(turn)
      if (members === undefined) groups.set(turn, [group])
      else members.push(group)
    }
    const answered = new Set([...flow.querySelectorAll(TURN_PROCESS_ANSWER_SELECTOR)]
      .map(row => row.getAttribute(CHAT_TURN_ATTRIBUTE) ?? ''))
    state = { groups, answered }
    flows.set(flow, state)
    return state
  }
}

/** Whether `element` is still the document's first match: connected, matching itself, and with no earlier sibling subtree holding one. The walk is short for seats the host mounts once and replaces whole. */
function stillFirstMatch(element: Element, selector: string) {
  if (!element.isConnected || !element.matches(selector)) return false
  for (let node: Element | null = element; node !== null; node = node.parentElement) {
    for (let earlier = node.previousElementSibling; earlier !== null; earlier = earlier.previousElementSibling) {
      if (earlier.matches(selector) || earlier.querySelector(selector) !== null) return false
    }
  }
  return true
}

/** The batch count the one shared body watch has seen: an absent seat is retried once per batch. */
let matchEpoch = 0
/** Generation counter bumped on closeHostSeats so cached seats drop prior-generation nodes and re-arm on next read. */
let seatGeneration = 0
/** Whether the shared body watch is open. One is enough for every seat. */
let matchEpochWatched = false
/** Stops the shared body watch; the entry's teardown drops it with the generation that opened it. */
let stopMatchEpochWatch: (() => void) | null = null

/** Open the one body watch the cached seats read: the first seat lookup opens it lazily. */
function openMatchEpochWatch() {
  if (matchEpochWatched) return
  matchEpochWatched = true
  // The bump runs inside the batch's own callback, so a `beforePaint` reader
  // (D40) sees the batch's nodes and phase/session attribute transitions rather
  // than the previous batch's answer.
  stopMatchEpochWatch = subscribeMutations(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: [PHASE_ATTRIBUTE, CONVERSATION_SESSION_ATTRIBUTE],
    beforePaint: true,
  }, () => {
    matchEpoch += 1
  })
}

/** Shared listeners for the page's active session id (D91). */
const sessionListeners = new Set<(sessionId: string | null) => void>()
let sessionLast: string | null = null
let stopSessionWatch: (() => void) | null = null

function closeSessionWatch() {
  if (stopSessionWatch !== null) stopSessionWatch()
  stopSessionWatch = null
  sessionListeners.clear()
}

/**
 * Drop the shared seat and session watches: the entry's teardown calls it, so a
 * page that gives the skin back keeps no body subscription behind. A later
 * generation invalidates kept seats and opens its own watch on its first read.
 */
export function closeHostSeats() {
  if (stopMatchEpochWatch !== null) stopMatchEpochWatch()
  stopMatchEpochWatch = null
  matchEpochWatched = false
  seatGeneration += 1
  matchEpoch += 1
  closeSessionWatch()
}

/**
 * The first match of `selector`, resolved once and kept while it stays the first match (D40): repeated batches reuse it, and the document is queried again only when the host replaced the element or mounted one before it. An answer of "nothing matched" is kept for the rest of the batch and retried after a later one; one body watch serves every cached seat, and closeHostSeats drops it with the generation. Exported for the seats one feature alone reads.
 */
export function cacheFirstMatch<T extends Element>(selector: string | (() => string)) {
  let kept: T | null = null
  let answered = false
  let seenEpoch = -1
  let seenGeneration = -1
  return () => {
    openMatchEpochWatch()
    const query = typeof selector === 'function' ? selector() : selector
    if (seenGeneration !== seatGeneration) {
      kept = null
      answered = false
      seenGeneration = seatGeneration
      seenEpoch = matchEpoch
    } else if (seenEpoch !== matchEpoch) {
      if (kept === null) answered = false
      seenEpoch = matchEpoch
    }
    if (kept !== null && stillFirstMatch(kept, query)) return kept
    if (kept === null && answered) return null
    kept = document.querySelector<T>(query)
    answered = true
    return kept
  }
}

/** The composer cards, kept current by the bus instead of queried every pass (D40). */
export function observeComposerCards(onChange?: () => void) {
  return observeMatches<HTMLElement>(COMPOSER_CARD_SELECTOR, onChange)
}

export const findComposerCard = cacheFirstMatch<HTMLElement>(COMPOSER_CARD_SELECTOR)

/** The model slot inside `scope`: the row a card's own composer render draws. */
export function findModelSlotIn(scope: ParentNode) {
  return scope.querySelector<HTMLElement>(MODEL_SLOT_SELECTOR)
}

/** The composer card `node` sits in, or null; `variant` narrows it to one variant. */
export function closestComposerCard(node: EventTarget | null | undefined, variant?: string) {
  if (variant === undefined) return closestFrom(node, COMPOSER_CARD_SELECTOR)
  return closestFrom(node, `${COMPOSER_CARD_SELECTOR}[${COMPOSER_VARIANT_ATTRIBUTE}="${variant}"]`)
}

/** The session scroller: the element the host hangs its own follow off (D40). */
export const findConversationScroller = cacheFirstMatch<HTMLElement>(CONVERSATION_SCROLL_SELECTOR)

/** The shown conversation: the element carrying its session id, and the id itself. */
const CONVERSATION_SESSION = `[${CONVERSATION_SESSION_ATTRIBUTE}]`

/** The shown conversation, kept while it stays the document's first match: a session switch mounts the next one, and an earlier match invalidates the kept element. */
export const findConversationSession = cacheFirstMatch<HTMLElement>(CONVERSATION_SESSION_SELECTOR)

export function closestConversationSession(node: EventTarget | null | undefined) {
  return closestFrom(node, CONVERSATION_SESSION)
}

/** A node outside conversations is shared UI; a retained inactive conversation owns no current stream (D3, D91). */
export function inCurrentConversation(node: Element) {
  const owner = closestConversationSession(node)
  return owner === null || owner === findConversationSession()
}

export function conversationSessionId(host: Element | null | undefined) {
  if (host === null || host === undefined) return null
  const id = host.getAttribute(CONVERSATION_SESSION_ATTRIBUTE)
  return typeof id === 'string' ? id : null
}

/** The id of the session the page shows, or null while none is chosen (D91). */
export function conversationSession(): string | null {
  return conversationSessionId(findConversationSession())
}

/**
 * Hear each session the page switches to, once per change (D91). One shared
 * bus subscription serves every listener so per-session states broadcast from a
 * single read per batch (D40).
 *
 * @returns unsubscribe.
 */
export function observeSession(onChange: (sessionId: string | null) => void): () => void {
  sessionListeners.add(onChange)
  if (stopSessionWatch === null) {
    sessionLast = conversationSession()
    stopSessionWatch = subscribeMutations(document.body, {
      beforePaint: true,
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: [PHASE_ATTRIBUTE, CONVERSATION_SESSION_ATTRIBUTE],
    }, () => {
      matchEpoch += 1
      const next = conversationSession()
      if (next === sessionLast) return
      sessionLast = next
      for (const listener of [...sessionListeners]) {
        try {
          listener(next)
        } catch (error) {
          reportError(error)
        }
      }
    })
  }
  return () => {
    sessionListeners.delete(onChange)
    if (sessionListeners.size === 0 && stopSessionWatch !== null) {
      stopSessionWatch()
      stopSessionWatch = null
    }
  }
}
