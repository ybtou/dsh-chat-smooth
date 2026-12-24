/**
 * The host's element seats: every query the plugin makes for a host element, each
 * resolved once and kept while it stays the document's first match (D40).
 *
 * The shared body watch is what lets an absent seat be retried once per mutation
 * batch: one subscription serves every seat, and closeHostSeats drops it with the
 * generation that opened it.
 */

import { COMPOSER_CARD_SELECTOR, COMPOSER_INPUT_SELECTOR, CONVERSATION_SCROLL_SELECTOR, CONVERSATION_SESSION_ATTRIBUTE, CONVERSATION_SESSION_SELECTOR, PHASE_ATTRIBUTE, PROCESS_GROUP_SELECTOR, CHAT_TURN_ATTRIBUTE, TURN_PROCESS_ANSWER_SELECTOR } from '@dsh-smooth-chat/contracts/dom'
import { observeMatches, subscribeMutations } from './bus'
import { currentSessionId } from './host-services'
import { closestFrom } from './dom'

/** Whether `element` is still the document's first match: connected, matching itself, and the root's own first match. */
function stillFirstMatch(element: Element, selector: string) {
  if (!element.isConnected || !element.matches(selector)) return false
  if (typeof element.getRootNode === 'function' && element.getRootNode() === document) return document.querySelector(selector) === element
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

/** A cache that holds DOM nodes and can release them when the plugin hands the page back. */
interface SeatReset {
  reset(): void
}

/** Weak so per-install and short-lived caches are not kept alive by the registry itself. */
const seatResets: WeakRef<SeatReset>[] = []

export function registerSeatReset(reset: SeatReset) {
  seatResets.push(new WeakRef(reset))
}

/** Release every live cache's nodes and drop the registrations whose cache was collected. */
function resetSeats() {
  let live = 0
  for (let index = 0; index < seatResets.length; index += 1) {
    const reference = seatResets[index]!
    const cache = reference.deref()
    if (cache === undefined) continue
    cache.reset()
    seatResets[live++] = reference
  }
  seatResets.length = live
}

/**
 * Drop the shared seat and session watches: the entry's teardown calls it, so a
 * page that gives the plugin back keeps no body subscription behind. A later
 * generation invalidates kept seats and opens its own watch on its first read.
 */
export function closeHostSeats() {
  if (stopMatchEpochWatch !== null) stopMatchEpochWatch()
  stopMatchEpochWatch = null
  matchEpochWatched = false
  seatGeneration += 1
  matchEpoch += 1
  resetSeats()
  closeSessionWatch()
}

/**
 * The first match of `selector`, resolved once and kept while it stays the first match (D40): repeated batches reuse it, and the document is queried again only when the host replaced the element or mounted one before it. An answer of "nothing matched" is kept for the rest of the batch and retried after a later one; one body watch serves every cached seat, and closeHostSeats drops it with the generation.
 */
export function cacheFirstMatch<T extends Element>(selector: string) {
  const state: SeatReset & {
    kept: T | null
    answered: boolean
    seenEpoch: number
    seenGeneration: number
  } = {
    kept: null,
    answered: false,
    seenEpoch: -1,
    seenGeneration: -1,
    reset() {
      this.kept = null
      this.answered = false
      this.seenEpoch = -1
      this.seenGeneration = -1
    },
  }
  registerSeatReset(state)
  return () => {
    openMatchEpochWatch()
    if (state.seenGeneration !== seatGeneration) {
      state.kept = null
      state.answered = false
      state.seenGeneration = seatGeneration
      state.seenEpoch = matchEpoch
    } else if (state.seenEpoch !== matchEpoch) {
      if (state.kept === null) state.answered = false
      state.seenEpoch = matchEpoch
    }
    if (state.kept !== null && stillFirstMatch(state.kept, selector)) return state.kept
    if (state.kept === null && state.answered) return null
    state.kept = document.querySelector<T>(selector)
    state.answered = true
    return state.kept
  }
}

/** The session scroller: the element the host hangs its own follow off (D40). */
export const findConversationScroller = cacheFirstMatch<HTMLElement>(CONVERSATION_SCROLL_SELECTOR)

/** The composer's editable surface: the one element a draft is typed into. */
export const findComposerInput = cacheFirstMatch<HTMLElement>(COMPOSER_INPUT_SELECTOR)

/** The host's composer cards, kept current by the bus: the wait line and follow read them each pass. */
export function observeComposerCards(onChange?: () => void) {
  return observeMatches<HTMLElement>(COMPOSER_CARD_SELECTOR, onChange)
}

/** A batch-scoped index of a flow's process groups and answered turns. */
export function createProcessTurnReader() {
  const cache: SeatReset & { flows: Map<Element, { groups: Map<string, Element[]>, answered: Set<string> }> } = {
    flows: new Map(),
    reset() { this.flows.clear() },
  }
  registerSeatReset(cache)
  const flows = cache.flows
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

/**
 * The id of the session the page shows, or null while none is chosen (D91).
 *
 * The host services answer it when they are there, which is the id the shell
 * itself reads; the conversation element carries the same id and answers for an
 * older host, which is what keeps one build serving every version (D3).
 */
export function conversationSession(): string | null {
  return currentSessionId() ?? conversationSessionId(findConversationSession())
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
