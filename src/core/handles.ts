/**
 * The handles the features write onto the shared registry, and what each one
 * answers. They stand beside the scheduler rather than in it: a feature's
 * shape is declared here once, and the scheduler reads that shape without
 * importing the feature that fills it.
 */

import type { FeatureHandle, SchedulerCalls } from '@dsh-chat-smooth/engine/scheduler'

/** What a feature writes under its own handle: the hooks the scheduler calls. */
export type { FeatureHandle }

/** What the follow reads off the folding (ui.chatFold): whether a door is rolling. */
export interface ChatFoldHandle extends FeatureHandle {
  isBusy(): boolean
}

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
  caret: FeatureHandle
  chatUpdate: FeatureHandle
}

/** Every handle a feature may read, including the one another package fills. */
export interface Handles extends FeatureHandles {
  chatSend: ChatSendHandle
}

export type HandleName = keyof Handles

/** What a feature's install sees of the registry: the two calls and its handles. */
export type Ui = SchedulerCalls & { [K in keyof Handles]?: Handles[K] }