import type { HostSnapshotSource } from './snapshot'

/** One session's model directory and the catalog it publishes (`modelDirectories`). */

/** The `modelDirectories` service: one session's model directory, by session id. */
export interface HostModelDirectoriesService {
  directoryFor(sessionId: string): HostModelDirectory
}

/** Model loading, selection and reactive catalog state for one session. */
export interface HostModelDirectory {
  store?: HostSnapshotSource<HostModelCatalogSnapshot>
  load?(): Promise<unknown> | undefined
  /** Pick a provider and model; it rejects on a failed selection, which the host's toast reports. */
  select(selection: { provider: string, model: string, reasoningEffort?: string }): Promise<unknown> | undefined
}

/** The model catalog's snapshot: the provider groups, what is picked, and how the load is doing. */
export interface HostModelCatalogSnapshot {
  groups: HostModelGroup[]
  current: { provider: string, model: string, reasoningEffort?: string } | null
  /** The store's load state: `idle` before the first load, `ready` once it answered. */
  status?: string
}

/** One provider group: its id, its display name, and its models. */
export interface HostModelGroup {
  id: string
  name?: string
  models: HostModelEntry[]
}

/** One model: its id, its name, its own description text, and the reasoning metadata the effort control reads. */
export interface HostModelEntry {
  id: string
  name: string
  /** The host's own description line, which the plugin's copy document overrides when it has one. */
  description?: string
  reasoning?: HostModelReasoning
}

/** How a model reasons: its default effort, and the efforts it offers. */
export interface HostModelReasoning {
  defaultEffort?: string
  efforts: { id: string, name: string }[]
}