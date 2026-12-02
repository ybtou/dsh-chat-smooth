/**
 * The chat-area vocabulary this package owns. Every attribute a stylesheet or a
 * neighbouring feature keys on lives here, so a rename touches one file.
 *
 * Element-level marks keep the upstream `data-dsh-claude-*` spelling: the fold,
 * the reveal and the follow negotiate through those marks, and the theme
 * package this one may sit beside writes and reads the same ones. The body
 * stamp and the animation answer are this package's own, so a page carrying
 * both plugins mounts two independent rule sets.
 */

import { PACKAGE_NAME } from '@dsh-chat-smooth/contracts/package'

export * from '@dsh-chat-smooth/contracts/prefs'
export { PACKAGE_NAME }

/** The one stylesheet this half mounts. */
export const STYLE_ID = 'dsh-chat-smooth-style'
export const STYLE_PLUGIN_CSS = `${PACKAGE_NAME}/client.css`
/** Tags a stylesheet the page already carries from another package. */
export const FOREIGN_SHEET_TAG = `${PACKAGE_NAME}/foreign-sheet`
/** The class prefix the engine's skin seam answers with. */
export const SKIN_CLASS_PREFIX = 'dsh-chat-motion'

/** The body stamp that marks this plugin's rules as live. */
export const STYLE_STAMP_ATTR = 'data-dsh-chat-motion'
/** The bundle's own version, written at install so a reader can tell one build from another. */
export const VERSION_ATTR = 'data-dsh-chat-smooth-version'
/** The resolved animation answer, written on the body: `reduced` or `full`. */
export const MOTION_ATTR = 'data-dsh-chat-motion-animation'
export const MOTION_REDUCED = 'reduced'
export const MOTION_FULL = 'full'

/** The settings namespace the host may serve before the package name answers. */
export const SETTINGS_ENTRY_FALLBACK = 'ui-skin-chat-motion'

/** The marks the engine reads through its skin seam. */
export const QUIET_ATTR = 'data-dsh-claude-quiet'
export const READER_HOLD_ATTR = 'data-dsh-claude-reader-hold'

/** The fold's own marks. */
export const CHAT_FOLD_ATTR = 'data-dsh-claude-chat-fold'
export const MESSAGE_FOLD_ATTR = 'data-dsh-claude-message-fold'
export const CHAT_ROLLING_ATTR = 'data-dsh-claude-rolling'

/** The follow's marks; `follow-hold` also tells a waiting row it is pinned. */
export const CHAT_FOLLOW_ATTR = 'data-dsh-claude-chat-follow'
export const FOLLOW_HOLD_ATTR = 'data-dsh-claude-follow-hold'

/** The reveal's marks and the numbers its highlight steps are cut from. */
export const CHAT_REVEAL_ATTR = 'data-dsh-claude-chat-reveal'
export const CHAT_REVEAL_RUN_ATTR = 'data-dsh-claude-reveal-run'
export const CHAT_REVEAL_STEPS = 8
export const CHAT_REVEAL_MIN_OPACITY = 0
export const CHAT_REVEAL_ALPHA_CURVE = 2
export const CHAT_REVEAL_HIGHLIGHT_PREFIX = 'dsh-claude-tok-'
export const CHAT_REVEAL_COLOR_VAR = '--dsh-claude-run-color'
/**
 * The caret's marks. The script writes all five: the stylesheet presses the
 * native caret down only on an element carrying CARET_ATTR, so a script that
 * never ran leaves the browser's own caret in place.
 */
export const CARET_ATTR = 'data-dsh-claude-caret'
export const CARET_LAYER_ATTR = 'data-dsh-claude-caret-layer'
export const CARET_VISIBLE_ATTR = 'data-dsh-claude-caret-visible'
export const CARET_HOST_ATTR = 'data-dsh-claude-caret-host'
/** A plain field the host laid in the composer seat; its caret is measured through a mirror. */
export const CARET_FIELD_ATTR = 'data-dsh-claude-field'

/** The update banner's marks: the published version it offers, and what it is doing. */
export const UPDATE_BANNER_ATTR = 'data-dsh-claude-update'
export const UPDATE_BANNER_STATE_ATTR = 'data-dsh-claude-update-state'

/**
 * The update check's own numbers. The feed is the repository's own manifest
 * rather than the releases API: that API answers 403 to a page carrying no
 * token of its own, while the raw file is served to any origin.
 */
export const UPDATE_FEED_URL = 'https://raw.githubusercontent.com/ybtou/dsh-chat-smooth/main/package.json'
/** How often a page left open for days asks again. */
export const UPDATE_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000
/** The first ask waits until the session's own first frames are done. */
export const UPDATE_FIRST_CHECK_MS = 8 * 1000
/** A failed ask (offline, blocked origin) comes back sooner than the interval. */
export const UPDATE_RETRY_MS = 10 * 60 * 1000
/** The version a reader closed the banner on. */
export const UPDATE_DISMISS_STORAGE_KEY = 'dsh-chat-smooth:update-dismissed'
/**
 * The commit the default branch stands at. A git copy is moved by a spec pinned
 * to a full commit, and the manifest names the version without naming the commit
 * that carries it, so the two are read apart.
 */
export const UPDATE_COMMIT_URL = 'https://api.github.com/repos/ybtou/dsh-chat-smooth/commits/main'
/** The repository a git copy of this package is installed from. */
export const UPDATE_REPO_SPEC = 'github:ybtou/dsh-chat-smooth'

/**
 * The detail section this package draws on its own page: the mark the stylesheet
 * keys on, and the registry read beside the repository feed. A registry copy is
 * moved to a published version, a Git copy to a commit, so the two are read apart.
 */
export const UPDATE_SECTION_ATTR = 'data-dsh-claude-update-section'
export const UPDATE_REGISTRY_URL = `https://registry.npmjs.org/${PACKAGE_NAME}/latest`

/** The reveal's own sheet: mounted with the feature, gone when it goes (D108). */
export const REVEAL_STYLE_ID = 'dsh-chat-smooth-reveal'
export const REVEAL_PLUGIN_CSS = `${PACKAGE_NAME}/reveal.css`
