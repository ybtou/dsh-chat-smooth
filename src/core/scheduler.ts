/**
 * The one call that starts the scheduler over the handles the features put on
 * the registry. What each handle answers is declared in core/handles, so this
 * module names no feature and imports none.
 */

import { installScheduler as mountScheduler } from '@dsh-chat-smooth/engine/scheduler'
import type { SchedulerUi } from '@dsh-chat-smooth/engine/scheduler'
import type { HostContext } from '@dsh-chat-smooth/engine/host'
import type { HandleName, Ui } from './handles'
import { loadPrefs, refreshMotionAttribute, subscribePrefs } from './prefs'

/**
 * Start the scheduler over the features installed right now.
 *
 * @param features - the handle names in install order; a feature switched off
 *     during this generation comes and goes, so every use re-checks the handle.
 */
export function installScheduler(ctx: HostContext, ui: Ui, features: HandleName[]) {
  // `chatSend` is no feature of this plugin: the scheduler walks the feature
  // handles only and skips a name whose handle is absent, while the follow
  // reads the send seat off the same registry.
  const registry = ui as unknown as SchedulerUi<HandleName>
  return mountScheduler(ctx, registry, features, {
    // The stored preferences rebuild every feature's reading of them.
    copyChange: [subscribePrefs],
    refresh: [],
    start: loadPrefs,
    systemMotionChanged: refreshMotionAttribute,
  })
}