/**
 * The handles this plugin puts on the shared registry, and the one call that
 * starts the scheduler over them. A feature's handle name is its manifest id;
 * the send seat a theme package may fill is read through the same registry but
 * belongs to no feature here, so it stands beside them.
 */

import { installScheduler as mountScheduler } from '@dsh-chat-smooth/engine/scheduler'
import type { FeatureHandle, SchedulerCalls, SchedulerUi } from '@dsh-chat-smooth/engine/scheduler'
import type { HostContext } from '@dsh-chat-smooth/engine/host'
import type { ChatFoldHandle } from '../features/chat-fold/chat-fold'
import { loadPrefs, refreshMotionAttribute, subscribePrefs } from './prefs'

/** What a feature writes under its own handle: the hooks the scheduler calls. */
export type { FeatureHandle }

/** The send flight of a theme package, met on the page and read by the follow. */
export interface ChatSendHandle {
  /** Whether a message is on its way to the transcript and the follow must hold. */
  isEntering(): boolean
}

/** The handles the features of this plugin write onto `ui`, by name. */
export interface FeatureHandles {
  /** The fold; its busy answer gates the follow's slide. */
  chatFold: ChatFoldHandle
  chatFollow: FeatureHandle
  chatReveal: FeatureHandle
  chatAnchor: FeatureHandle
  rowSkip: FeatureHandle
  turnNav: FeatureHandle
}

/** Every handle a feature may read, including the one another package fills. */
export interface Handles extends FeatureHandles {
  chatSend: ChatSendHandle
}

export type HandleName = keyof Handles

/** What a feature's install sees of the registry: the two calls and its handles. */
export type Ui = SchedulerCalls & { [K in keyof Handles]?: Handles[K] }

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