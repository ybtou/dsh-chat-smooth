import { REWIND_PEER_PACKAGE } from '@dsh-chat-smooth/contracts/session-rewind'
/** The chat column. */
export const CHAT_FLOW_SELECTOR = '[data-chat-flow]'
/**
 * On every row of a turn's process: all of a running turn's rows, and once the
 * turn ends, every row but its answer, whether or not the turn stands folded.
 */
export const TURN_PROCESS_MEMBER_ATTRIBUTE = 'data-turn-process-member'
/** One thinking row; its phase is its data-state attribute. */
export const THINK_ROW_SELECTOR = '[data-variant="think"]'
/**
 * The rendered reasoning text inside a thinking row, whatever the host's body
 * wrapper is called: the module slides it inside the window it gives that body.
 */
export const REASONING_TEXT_SELECTOR = '[data-markdown-variant]'
/**
 * The phase of a thinking row or a tool call's own view (the page's phase is
 * `data-phase`, D3); `running` while that piece of work is under way.
 */
export const ROW_PHASE_ATTRIBUTE = 'data-state'
/** The phase value while the model is still thinking, or a call is still running. */
export const RUNNING_STATE = 'running'
/** The markdown layer marks the container with this while an assistant message streams. */
export const STREAMING_SELECTOR = '[data-streaming]'
/** The same contract as an attribute name: the reveal watches it appearing and going. */
export const STREAMING_ATTRIBUTE = 'data-streaming'
/**
 * TextShimmer's swept element: while it is attached, that piece of content
 * is still moving.
 */
export const SHIMMER_ATTRIBUTE = 'data-shimmer'
/** The shimmer attribute in selector form. */
export const SHIMMER_SELECTOR = `[${SHIMMER_ATTRIBUTE}]`
/** The chat column's scroller; the host hangs its own follow off it. */
export const CONVERSATION_SCROLL_SELECTOR = '[data-conversation-scroll]'
/** The same contract in selector form. */
export const FOLLOWING_TAIL_SELECTOR = '[data-chat-following-tail]'
/** How close to the end counts as reading the tail: the host's own threshold. */
export const FOLLOW_THRESHOLD_PX = 25
/**
 * The live turn's status line, the host's "deep diving" row: the chat flow's
 * last row while the session runs, with its own label and ticking clock.
 */
export const CHAT_RUNNING_SELECTOR = '[data-chat-running]'
/** The composer area: a pointer or key inside it is the reader typing, not taking the scroll over. */
export const COMPOSER_SELECTOR = '[data-composer-seat]'
/** The composer's editable surface (contenteditable); the caret motion is drawn for it. */
export const COMPOSER_INPUT_SELECTOR = '[data-composer-input]'
/**
 * The seat's plain field: a question card's answer box, and any other textarea
 * the host lays inside the composer seat. It has no contenteditable, so the
 * caret there is measured through a mirror instead of a range.
 */
export const COMPOSER_TEXTAREA_SELECTOR = '[data-composer-seat] textarea'
/**
 * Host composition state. Never move focus or rewrite selection while set:
 * doing so cancels uncommitted input in the contenteditable editor.
 */
export const COMPOSER_COMPOSING_ATTRIBUTE = 'data-composer-composing'
/** The card the input sits in; the send flight lifts a copy of the whole card. */
export const COMPOSER_CARD_SELECTOR = '[data-composer-card]'
/** The echo bubble the host mounts the moment a submission goes through. */
export const SUBMISSION_ECHO_SELECTOR = '[data-submission-echo]'
/** The bubble the host mounts for a steering message until the turn takes it in. */
export const PENDING_STEERING_SELECTOR = '[data-pending-steering]'
/**
 * The bubble the host draws around a reader's message, marked on the bubble
 * itself: the reader's own message is told from the answer's without its text.
 */
export const MESSAGE_BUBBLE_SELECTOR = '[data-message-bubble]'
/**
 * The key of the chat node a flow row renders, the same key the loaded
 * timeline's node carries: how a row is matched to its node, whose `seq` is the
 * event the message arrived in.
 */
export const CHAT_NODE_KEY_ATTRIBUTE = 'data-chat-node-key'
/** The host puts this on every process group. */
export const PROCESS_GROUP_SELECTOR = '[data-step-process]'
/** The host puts this on every process group's body. */
export const PROCESS_BODY_SELECTOR = '[data-step-process-body]'
/** The content layer inside a process group's body; that layer is the one that scrolls. */
export const PROCESS_CONTENT_SELECTOR = '[data-step-process-content]'
/** On a process group's root while this tier does not cap the body (detailed, fully expanded). */
export const PROCESS_EXPANDED_MODE_ATTRIBUTE = 'data-group-expanded-mode'
/**
 * On the chat column while the host animates its own folds: under the next-input
 * collapse timing, while a turn runs and shortly after. There the host rolls a
 * process group's body shut itself, unless the system asks for reduced motion.
 */
export const CHAT_MOTION_SCOPE_SELECTOR = '[data-chat-motion]'
/** On every chat row: the turn the row belongs to. */
export const CHAT_TURN_ATTRIBUTE = 'data-chat-turn'
/** On a settled user row; the submission hold keys on its arrival. */
export const USER_ROW_KIND = 'user'
/** On a steering message's row: a message the reader sent into the running turn, rendered with the reader's own bubble. */
export const STEERING_ROW_KIND = 'steering'
/** The kind attribute itself, whose values say what a flow row is. */
export const FLOW_KIND_ATTRIBUTE = 'data-chat-flow-kind'
/** The kind of an assistant step's row: its thinking or its output. */
export const ASSISTANT_STEP_KIND = 'assistant-step'
export const TOOL_CALL_KIND = 'tool-call'
/**
 * One row of a process group's body: a flow item mounted in the body's content
 * layer as the step it stands for arrives. The host adds these to a body that
 * already stands, so an addition here is one new row rather than a new group.
 */
export const PROCESS_ROW_SELECTOR = `${PROCESS_CONTENT_SELECTOR} > [${FLOW_KIND_ATTRIBUTE}]`
/**
 * The assistant step outside the turn's process. A running turn marks its answer
 * as a process member too, so this matches the process-closing answer only after the turn ends.
 */
export const TURN_PROCESS_ANSWER_SELECTOR = `[${FLOW_KIND_ATTRIBUTE}="${ASSISTANT_STEP_KIND}"]:not([${TURN_PROCESS_MEMBER_ATTRIBUTE}])`
/**
 * Which part of an assistant step a row holds: the host splits a step into its
 * thinking and its output and writes the part on the row.
 */
export const CHAT_GROUP_PART_ATTRIBUTE = 'data-chat-group-part'
/** The part value of a step's thinking row. */
export const CHAT_GROUP_PART_REASONING = 'reasoning'
/** Non-reasoning assistant row; live turns also mark this row as a process member until they close. */
export const CHAT_ANSWER_ROW_SELECTOR = `[${FLOW_KIND_ATTRIBUTE}="${ASSISTANT_STEP_KIND}"]:not([${CHAT_GROUP_PART_ATTRIBUTE}="${CHAT_GROUP_PART_REASONING}"])`
/** The header's non-decorative child; host icon and chevron are aria-hidden. */
export const PROCESS_HEADER_LABEL_SELECTOR = ':scope > :not([aria-hidden="true"])'
/** A process group's header control. */
export const PROCESS_ACTIVITY_SELECTOR = 'button[data-process-activity]'
/** A fold: the host's DisclosureRow, and every other control that opens and closes something. */
export const DISCLOSURE_ROW_SELECTOR = '[data-disclosure-row]'
/** Optional DisclosureRow wrapper; when present, the body is its sibling rather than the row's. */
export const DISCLOSURE_HEADER_SELECTOR = '[data-disclosure-header]'
/**
 * On a row the host lets the reader open and fold: present while it stands
 * open. A thinking row is folded when this is absent.
 */
export const EXPANDED_ATTRIBUTE = 'data-expanded'
export const FOLD_TOGGLE_SELECTOR = '[aria-expanded]'
/** Controls whose opening is skipped whole: a turn's header and its trigger notice. */
export const FOLD_SKIPPED_CONTROL_SELECTOR = '[data-turn-process], [data-turn-trigger]'

/* ---------- the frame around the chat ---------- */

/** The shown conversation column, and the session id it carries. */
export const CONVERSATION_SESSION_SELECTOR = '[data-phase="active"] [data-conversation-session]'
export const CONVERSATION_SESSION_ATTRIBUTE = 'data-conversation-session'
/** The page's own phase: `hero` before a session is chosen, `active` once one is shown. */
export const PHASE_ATTRIBUTE = 'data-phase'
/** The composer variant the host puts on the card (`hero` / `default`). */
export const COMPOSER_VARIANT_ATTRIBUTE = 'data-composer-variant'
/** Slot anchors delimit part-walk regions, avoiding document-wide queries (D3). */
export const SIDEBAR_SLOT_SELECTOR = '[data-slot="sidebar"]'
/** The host's own light/dark flip, written on `<body>`. */
export const DARK_THEME_ATTRIBUTE = 'data-ds-dark-theme'
/** Every untagged stylesheet in `<head>`: the host's claim sweep would otherwise take a sibling's. */
export const UNTAGGED_SHEET_SELECTOR = 'style:not([data-plugin])'
/** The sheet dsh-rewind's browser half tags with its package name while it runs, read to hand the rewind write actions over (D111). */
export const REWIND_PEER_SHEET_SELECTOR = `style[data-plugin="${REWIND_PEER_PACKAGE}"]`
