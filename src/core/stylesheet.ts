/**
 * The two tables this half mounts: the main one, carrying the token block and
 * the six feature sheets, and the reveal's step rules, which stand only while
 * the reveal runs (D108). Both go through the engine's mount, so each carries
 * the package's tag and only its own generation may remove it.
 */

import { mountStylesheet, parkForeignSheets as park } from '@dsh-chat-smooth/engine/stylesheet'
import { FOREIGN_SHEET_TAG, PACKAGE_NAME, REVEAL_PLUGIN_CSS, REVEAL_STYLE_ID, STYLE_ID, STYLE_PLUGIN_CSS } from '../constants'
import { TOKEN_CSS } from '../theme/tokens'
import rowSkipCss from '../features/row-skip/row-skip.css'
import turnNavCss from '../features/turn-nav/turn-nav.css'
import foldCss from '../features/chat-fold/fold.css'
import chatFollowCss from '../features/chat-follow/chat-follow.css'
import messageFoldCss from '../features/chat-fold/message-fold.css'
import foldMotionCss from '../features/chat-fold/fold-motion.css'

/** The feature sheets in ascending rank: row-skip 55, turn-nav 150, follow 160, fold 170, message-fold 205, fold-motion 210. */
const FEATURE_SHEETS = [rowSkipCss, turnNavCss, chatFollowCss, foldCss, messageFoldCss, foldMotionCss]

/** The selector an untagged stylesheet wears before this package claims the head's sheets. */
const UNTAGGED_SHEET_SELECTOR = 'head > style:not([data-plugin])'

/** Tag the sheets other packages put on the page, so this package's bookkeeping leaves them alone. */
export function parkForeignSheets() {
  park(UNTAGGED_SHEET_SELECTOR, STYLE_ID, FOREIGN_SHEET_TAG)
}

/** Mount the token block and the six feature sheets; @returns the stop for this generation. */
export function mountMainStylesheet() {
  return mountStylesheet({
    id: STYLE_ID,
    text: [TOKEN_CSS, ...FEATURE_SHEETS].join('\n'),
    packageName: PACKAGE_NAME,
    pluginCss: STYLE_PLUGIN_CSS,
  })
}

/** Mount the reveal's step rules; @returns the stop for this generation. */
export function mountRevealStylesheet(text: string) {
  return mountStylesheet({ id: REVEAL_STYLE_ID, text, packageName: PACKAGE_NAME, pluginCss: REVEAL_PLUGIN_CSS })
}
