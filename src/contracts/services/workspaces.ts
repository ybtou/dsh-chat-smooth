import type { HostSnapshotSource } from './snapshot'

/** The workspace list, its browser's view state, and opening a session into one (`workspaces`, `uiWorkspace`). */

/** The workspace list (`workspaces.list`): the workspace rows, and which sessions are archived. */
export interface HostWorkspaceListSnapshot {
  /** `pending` until the host's list has answered; the readers wait for `ready`. */
  phase?: string
  items: HostWorkspaceRow[]
  archivedSessionIds: string[]
  /** Absent while the host has not published its session pin set. */
  pinnedSessionIds?: readonly string[]
}

/** One workspace: its identity, its name, where it lives, and the sessions under it. */
interface HostWorkspaceRow {
  workspaceId: string
  title: string
  path: string
  sessionIds: string[]
}

/** The `workspaces` service: the list, and taking one session back out of the archive. */
export interface HostWorkspacesService {
  list: HostSnapshotSource<HostWorkspaceListSnapshot>
  /** Take a session out of the archive; it rejects when the host refuses. */
  unarchiveSession(id: string): Promise<unknown>
}

/** Session-list grouping: sibling Workspace sections, a Workspace tree, or one flat list. */
export type HostSessionGroupBy = 'workspace' | 'workspace-tree' | 'flat'

/** Session order: the reader's saved positions or current recency. */
export type HostSessionOrderBy = 'manual' | 'updated'

/** Which archived rows the host's tree shows: `default` hides them, `show` keeps them, `only` shows nothing else. */
export type HostArchivedFilter = 'default' | 'show' | 'only'

/** The workspace browser's view state, as the host's own view menu reads it. */
export interface HostWorkspaceViewSnapshot {
  groupBy: HostSessionGroupBy
  /** Absent in hosts that predate manual ordering; ordering features stand down. */
  orderBy?: HostSessionOrderBy
  /** Absent until the host filters; a missing value reads as `default`. */
  archivedFilter?: HostArchivedFilter
}

/** `sidebar.workspaces` returns the view menu's own store; writes through `actions` drive that menu. */
export interface HostWorkspaceViewStore {
  getSnapshot(): HostWorkspaceViewSnapshot
  /** The rendered view instance publishes ordering changes even when no row moves. */
  subscribe?(listener: () => void): () => void
  actions: {
    setGroupBy(mode: HostSessionGroupBy): void
    setArchivedFilter(filter: HostArchivedFilter): void
  }
}

/** The shell's `uiWorkspace`: open one session, or start a new one in a workspace, as a single UI navigation action. */
export interface HostUiWorkspaceService {
  openSession(id: string): void
  /** Start a new session, in `workspaceId` when one is named; the search palette's project row and its new-session action press it. */
  startSession(workspaceId?: string): void
}