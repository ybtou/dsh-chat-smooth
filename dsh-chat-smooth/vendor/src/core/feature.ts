import type { HostContext } from '@dsh-smooth-chat/engine/host'
import type { Prefs } from './prefs'
import type { FeatureHandle } from '@dsh-smooth-chat/engine/scheduler'

/**
 * A feature's manifest: the data-only half the generated registry reads.
 * Upstream carries preference/settings metadata; this plugin keeps the fields
 * the installer uses and tolerates the upstream metadata fields as optional so
 * the ported manifests can stay close to their source.
 */
export interface FeatureManifest {
  id: string
  order: number
  contracts: string[]
  stylesheets: { file: string, rank: number, gate?: boolean, scope?: string }[]
  pref?: keyof Prefs
  prefValues?: string[]
  ungated?: string
  yieldsTo?: string
  settingsRows?: unknown[]
  cases?: string[]
  scenarios?: string[]
  reads?: string[]
  load?: string
}

/** What the fold and the follow negotiate through. */
export interface ChatFoldHandle extends FeatureHandle {
  isBusy(): boolean
}
export interface ChatSendHandle extends FeatureHandle {
  isEntering(): boolean
}

/**
 * What the character fade publishes for the follow.
 *
 * A character the host has written takes its place on the column whether or not
 * its turn to fade has come, so a slide that reads only the column's growth
 * treats an answer with a thousand characters still in the queue as one that is
 * entirely on the page. The count is the reveal's own; the follow turns it into
 * a distance.
 */
export interface CharFadeHandle extends FeatureHandle {
  /** Characters laid out but not yet drawn — in the queue, not yet fading. */
  pendingChars(): number
  /** Characters written since this was last asked; the tally starts over. */
  takeLaidOutChars(): number
}

/** The handles the ported features read off `ui`. */
export interface Ui {
  chatFold?: ChatFoldHandle
  chatSend?: ChatSendHandle
  chatFollow?: FeatureHandle
  chatWait?: FeatureHandle
  charFade?: CharFadeHandle
  schedule?: () => void
  retire?: (name: string) => void
}

/** Upstream's `FeatureUi<typeof manifest>` narrows `ui` to the feature's reads. */
export type FeatureUi<_M = unknown> = Ui

export type FeatureInstall = (ctx: HostContext, ui: Ui) => (() => void) | void
export interface Feature extends FeatureManifest {
  install: FeatureInstall
}

// Upstream settings-row types, kept as permissive aliases for ported manifests.
export type SettingsRowView = Record<string, unknown>
export type SettingsControlsOf<_M = unknown> = Record<string, unknown>
