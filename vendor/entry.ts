/**
 * The vendored half: three features carried over from `dsh-smooth-chat` —
 * the waiting line (its loader, wording, clock, sticky pin and sweep band), the
 * drawn caret, and the arrival/departure fade of transcript rows.
 *
 * This module is the only seam between that code and this plugin. It hands the
 * engine its vocabulary before anything asks for it, mounts the one stylesheet
 * the copied sources name, and exports the three installers the plugin's own
 * installer calls. Nothing here decides when a feature runs: that stays in
 * `src/90-install.js`, beside the plugin's own switches.
 *
 * The sources under `vendor/src` are unchanged except where a reader can see
 * them: `core/prefs.ts` answers from this plugin's switches instead of a second
 * store of its own, and `constants.ts` carries this plugin's body stamp, quiet
 * mark and hold marks so the two halves write one vocabulary.
 */
import { adoptSkin } from './src/engine/skin'
import { STYLE_ID, PACKAGE_NAME, QUIET_ATTR, READER_HOLD_ATTR, SKIN_CLASS_PREFIX, STYLE_STAMP_ATTR } from './src/constants'
import { PREFS_BRIDGE_KEY, motionReduced } from './src/core/prefs'
import { install as installCaret } from './src/features/caret/caret'
import { install as installFollow } from './src/features/chat-follow/chat-follow'
import { install as installRise } from './src/features/chat-rise/chat-rise'
import { install as installWait } from './src/features/chat-wait/chat-wait'
import { installRipple } from './src/features/home-ripple/home-ripple'
import { STYLESHEET } from 'virtual:dsh-smooth-chat/generated'

adoptSkin({
  packageName: PACKAGE_NAME,
  classPrefix: SKIN_CLASS_PREFIX,
  stamp: STYLE_STAMP_ATTR,
  quiet: QUIET_ATTR,
  readerHold: READER_HOLD_ATTR,
  motionReduced,
})

/** The sheet as mounted right now, so a second install replaces it instead of stacking another. */
let mounted: HTMLStyleElement | null = null

/**
 * Mount the copied feature sheets: tokens, the shared motion and swapping-text
 * parts, and the three features' own rules. Every rule is scoped under the body
 * stamp this plugin already writes, so the page carries none of them while the
 * plugin is off.
 *
 * @returns the unmount, which removes only the sheet this call mounted.
 */
function mountSheet(): () => void {
  if (mounted === null) {
    const sheet = document.createElement('style')
    sheet.id = STYLE_ID
    sheet.textContent = STYLESHEET
    document.head.appendChild(sheet)
    mounted = sheet
  }
  const own = mounted
  return () => {
    if (mounted !== own) return
    own.remove()
    mounted = null
  }
}

export { PREFS_BRIDGE_KEY, installCaret, installFollow, installRise, installWait, installRipple, mountSheet }

/** Exported for the offline dense-stream check (scripts/check-dense-stream.mjs); not part of the client API. */
export { createStreamSlide } from './src/features/chat-follow/stream-slide'

/** Exported for the offline rc.3 contract check (scripts/check-rc3.mjs); not part of the client API. */
export { markRunningParts } from './src/features/chat-wait/chat-wait'

/** Exported for the offline rc.4/rc.5 contract checks (scripts/check-rc4.mjs, check-rc5.mjs); not part of the client API. */
export { activityChoice, activityWords, callDescription } from './src/features/chat-wait/turn-activity'

/** Exported for the offline rc.5/corner-dots checks (scripts/check-rc5.mjs); not part of the client API. */
export { CornerDotsPlayer } from './src/features/chat-wait/corner-dots-player'

/** Exported for the offline upstream-sync check (scripts/check-upstream.mjs); not part of the client API. */
export { foreignRunningLineOwns } from './src/features/chat-wait/running-owner'
export { STATE_CONFIGS, evaluateState, nextSeamAfter } from './src/features/chat-wait/corner-dots'
export { readFollowTail } from './src/features/chat-follow/follow-tail'
