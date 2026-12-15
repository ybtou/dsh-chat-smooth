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

/** The handles the ported features read off `ui`. */
export interface Ui {
  chatFold?: ChatFoldHandle
  chatSend?: ChatSendHandle
  chatFollow?: FeatureHandle
  chatWait?: FeatureHandle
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
