/** The selectors and timings one press is read with. */

export { FOLD_SKIPPED_CONTROL_SELECTOR, FOLD_TOGGLE_SELECTOR } from '@dsh-chat-smooth/contracts/dom'

/** Popup controls (menus, dialogs, lists): they open no folding body, so the whole module skips them. */
export const FOLD_POPUP_SELECTOR = '[aria-haspopup]'

/** An intent older than this is no longer trustworthy (no layout change followed, or it came from elsewhere). */
export const FOLD_INTENT_TTL_MS = 500