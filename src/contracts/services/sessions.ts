import type { HostServiceLookup } from './lookup'
import type { HostSnapshotSource } from './snapshot'

/** The session list, one session's binding, its live status and the selected-session seat (`sessions`, `uiSession`). */

/** The Agent Teams remote: it saves one session's team selection and answers with the host's outcome. */
export interface HostAgentTeamsRemote {
  setEnabled(sessionId: string, enabled: boolean): Promise<{ ok: true } | { ok: false, error: { message: string } }>
}

/** The session list's own snapshot: every row's summary. */
export interface HostSessionListSnapshot {
  /** `pending` until the host's list has answered; the readers wait for `ready`. */
  phase?: string
  ids: string[]
  byId: Record<string, HostSessionSummary>
  /** Per-session projection values the list carries, such as a session's subagent catalog. */
  projectionsBySession: Record<string, { values?: { subagentCatalog?: unknown[] } }>
}

/** One row of the session list: what the search palette and the home figures read of it. */
export interface HostSessionSummary {
  id: string
  /** Whether it runs right now (the mascot's crowd count). */
  running?: boolean
  /** `subagent` or `side` for child/side conversations hidden from the main sidebar and search lists. */
  origin?: string
  /** A placeholder the host never prompted. */
  blank?: boolean
  displayTitle: string
  updatedAt: number
}

/** One row of the remote session list (`remote.session.list`): its projections, and when it moved. */
export interface HostSessionRow {
  updatedAt: number
  projections?: { values?: HostSessionProjectionValues }
}

/** Session-list projections used by home usage aggregation. */
interface HostSessionProjectionValues {
  sessionListMetadata?: { blank?: boolean, lastPromptAt?: number }
  tokenUsage?: {
    uncachedInputTokens?: number
    outputTokens?: number
    cacheReadTokens?: number
    cacheWriteTokens?: number
  }
  modelSelection?: { next?: { model?: string }, lastUsed?: { model?: string } }
}

/** What the remote session list answers: whether it worked, and the rows. */
export interface HostRemoteListAnswer {
  ok?: boolean
  value?: { items?: HostSessionRow[] }
}

/** `value.title` is the host-normalized title that the row and header will display. */
export interface HostSessionRenameAnswer {
  ok?: boolean
  value?: { title?: string, seq?: number }
  error?: { message?: string }
}

/** Feed events used by the skin; readers must ignore unknown host event types. */
export type HostSessionEvent =
  | { type: 'turn/end', data: { reason: { kind?: string } } }
  | { type: 'tool/result', data: { message: { isError?: boolean }, error?: { name?: string } } }
  | { type: 'compaction/start', data: { compactionId: string } }
  | { type: 'compaction/end', data: { compactionId: string, error?: unknown } }

/** One entry of a feed window: a live event, or the host's own bookkeeping. */
export interface HostFeedEntry {
  type: string
  event: HostSessionEvent
}

/** `atSeq` is the inclusive source-event boundary; omitted means the latest completed turn. */
export interface HostSessionForkRequest {
  sessionId: string
  atSeq?: number
  increaseTitle?: boolean
  onCreated?(childId: string): void
}

/** The `sessions` service: the list, one session's binding, and a refresh. */
export interface HostSessionsService {
  list: HostSnapshotSource<HostSessionListSnapshot>
  binding(id: string): HostSessionBinding | undefined | null
  /** Fork rejects `atSeq` values that are not source-log event boundaries. */
  fork?(request: HostSessionForkRequest): Promise<string>
  /** Pull the list again; the host's own single-flight refresh, so a pull under way is reused. */
  refresh(): Promise<unknown>
}

/** Session, live event feed and service lookup context for one binding. */
export interface HostSessionBinding {
  session?: HostSession
  eventSource?: HostSnapshotSource<{ entries: HostFeedEntry[], change: HostFeedChange }>
  /** The binding's own context, which its services are read through. */
  ctx: HostServiceLookup
}

/** What the feed's last change was: whether the compaction list was replaced, or one entry arrived. */
export interface HostFeedChange {
  kind: string
  entries?: HostFeedEntry[]
}

/** One session: its projections, which the skin reads by face name, its state, and its command seat. */
export interface HostSession {
  projections?: {
    faceOf(name: string): HostSnapshotSource<unknown>
  }
  /** The session's own state: `open` while the shell has it mounted. */
  getSnapshot?(): { openState?: string }
  /** Run one of the host's own slash commands in this session (`/permission …`); null where the host offers none. */
  command(text: string): Promise<HostCommandResult> | null | undefined
}

/** What a host slash command answers: whether it ran, and what it matched. */
interface HostCommandResult {
  ok?: boolean
  value?: { matched?: boolean, [field: string]: unknown }
}

/** The live status map (`uiSession.sessionStatus`): how each session is doing right now, by id. */
export interface HostSessionStatusSnapshot extends Iterable<[string, HostSessionStatus]> {
  get(id: string): HostSessionStatus | undefined
  values(): IterableIterator<HostSessionStatus>
}

/** The live status service (`uiSession.sessionStatus`): the per-session map, and the host's own unread mark where the package ships one. */
export interface HostSessionStatusService extends HostSnapshotSource<HostSessionStatusSnapshot> {
  mark?(sessionId: string, unread: boolean): Promise<void>
  readingReady?: HostSnapshotSource<boolean>
}

/** One session's live status: whether it runs, waits on the reader, or finished unread. */
interface HostSessionStatus {
  running?: boolean
  pendingInteraction?: unknown
  completionUnread?: boolean
}

/** The shell's `uiSession`: which session is selected. */
export interface HostUiSessionService {
  current?: {
    value?: { key?: unknown }
    /** Main-view identity changes; absent where a host publishes none. */
    subscribe?(listener: () => void): () => void
  }
  /** The live status table the host also publishes under `uiSession.sessionStatus`; present where that standalone service is not offered. */
  sessionStatus?: HostSessionStatusService
}