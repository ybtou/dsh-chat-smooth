/**
 * The client half's entry: hand the engine this package's vocabulary, then
 * install the chat-area motion and let the host's effect own the teardown.
 */

import { adoptSkin } from '@dsh-chat-smooth/engine/skin'
import type { HostContext } from '@dsh-chat-smooth/engine/host'
import { PACKAGE_NAME, QUIET_ATTR, READER_HOLD_ATTR, SKIN_CLASS_PREFIX, STYLE_STAMP_ATTR } from './constants'
import { adoptHostContext } from './core/host-context'
import { installChatMotion } from './core/install'
import { motionReduced } from './core/prefs'

adoptSkin({
  packageName: PACKAGE_NAME,
  classPrefix: SKIN_CLASS_PREFIX,
  stamp: STYLE_STAMP_ATTR,
  quiet: QUIET_ATTR,
  readerHold: READER_HOLD_ATTR,
  motionReduced,
})

/** Install the chat-area motion; the host calls this once per page. */
export function apply(ctx: HostContext) {
  adoptHostContext(ctx)
  const teardown = installChatMotion(ctx)
  if (typeof ctx.effect === 'function') ctx.effect(() => teardown, `${PACKAGE_NAME}: chat motion`)
  return teardown
}
