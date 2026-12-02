/** The profile manager's plugin inventory and its two answers (`plugins`, `bundles`). */

/** The profile manager's plugin inventory: whether it can manage anything at all. */
export interface HostInventoryAnswer {
  ok?: boolean
  error?: { message?: string }
  value: { managementAvailable?: boolean }
}

/** One plugin bundle the profile manager lists; a bundle that failed to load carries `error`. */
export interface HostPluginBundle {
  name: string
  error?: unknown
  /** The bundle's own description, for a bundle whose manifest names none. */
  description?: string
  /** The bundle's own manifest text, which the host resolves through the locale service. */
  meta?: { title?: unknown, description?: unknown, icon?: string }
  /** The installed package's version, when its manifest declares one. */
  version?: string
  /**
   * The spec `pnpm add` accepts for a profile dependency the installation does not
   * also supply: a registry range, a Git spec, or a local path. Absent for a bundle
   * the installation ships itself.
   */
  source?: string
  /**
   * How the manager can move this bundle: a registry dependency and a git copy
   * pinned to a commit are the two it updates, and a copy installed by path
   * (`link:`) carries neither.
   */
  update?: 'registry' | 'git'
}

/** The plugin manager's answer to `listBundles()`. */
export interface HostBundleListAnswer {
  ok?: boolean
  error?: { message?: string }
  value: HostPluginBundle[]
}

/** One update's own result: what the manager did, and the build approvals it still wants. */
export interface HostBundleUpdate {
  readonly from?: string
  readonly to?: string
  readonly step?: string
  /** The run's outcome; `pendingBuilds` names the `allowBuilds` keys still undecided. */
  readonly result?: { readonly changed?: boolean, readonly pendingBuilds?: unknown }
}

/** The plugin manager's answer to one update. */
export interface HostPluginManagerAnswer {
  ok?: boolean
  error?: { message?: string }
  value?: HostBundleUpdate
}