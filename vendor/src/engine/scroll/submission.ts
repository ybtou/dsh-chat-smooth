import { CHAT_RUNNING_SELECTOR, SIDEBAR_SLOT_SELECTOR, STREAMING_SELECTOR, SUBMISSION_ECHO_SELECTOR } from '@dsh-smooth-chat/contracts/dom'
import { SUBMISSION_ROW_SELECTOR } from '../chat-dom'

/**
 * The longest the stream slide stands down after a submission arrives: the
 * host's jump to a message just sent is deliberate. The hold is not a timer
 * though — the echo row is what says the jump is still in flight. Its swap for
 * the settled row moves the position again, and once it is gone the rows
 * arriving are the answer's: a tool call or a thinking row put on the page in
 * the second after a question would otherwise ride an un-slid jump, which is
 * exactly the step a reader sees.
 */
const SUBMISSION_HOLD_MS = 1200

/** Subtrees whose mutations are streaming tokens or sidebar chrome, never a user submission row. */
const NON_SUBMISSION_SUBTREE = `${SIDEBAR_SLOT_SELECTOR}, ${STREAMING_SELECTOR}, ${CHAT_RUNNING_SELECTOR}`

/** Until this moment the stream slide stands down at most: the reader's own message just arrived. */
let holdUntil = 0

/** Whether the stream slide (features/chat-follow/chat-follow.ts) stands down for the reader's own message right now. */
export function submissionHolds() {
  if (performance.now() >= holdUntil) return false
  // The echo standing is the reading that the jump has not settled yet.
  return document.querySelector(SUBMISSION_ECHO_SELECTOR) !== null
}

/** Drop the hold: a session switch must not carry the previous conversation's submission into the next one. */
export function forgetSubmission() {
  holdUntil = 0
}

function hasSubmissionNode(nodes: NodeList) {
  for (let i = 0; i < nodes.length; i += 1) {
    const node = nodes[i]
    if (node instanceof Element && (node.matches(SUBMISSION_ROW_SELECTOR) || node.querySelector(SUBMISSION_ROW_SELECTOR) !== null)) {
      return true
    }
  }
  return false
}

/** Every observed change of the body: a submission's arrival. Returns whether this batch armed the pause. */
export function noteBodyChanges(records: MutationRecord[]): boolean {
  for (let i = 0; i < records.length; i += 1) {
    const record = records[i]
    if (record.addedNodes.length === 0 && record.removedNodes.length === 0) continue
    if (record.target instanceof Element && record.target.closest(NON_SUBMISSION_SUBTREE) !== null) continue
    if (hasSubmissionNode(record.addedNodes) || hasSubmissionNode(record.removedNodes)) {
      holdUntil = performance.now() + SUBMISSION_HOLD_MS
      return true
    }
  }
  return false
}