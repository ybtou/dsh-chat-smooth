/**
 * The host client services this plugin reads, typed to the fields the ported
 * chat-motion features use. Kept compatible with both the local engine and the
 * upstream contracts shape so the ported feature code compiles unchanged.
 */

export interface HostServiceLookup {
  get(name: string): unknown
}

export interface HostSnapshotSource<Snapshot> {
  getSnapshot(): Snapshot | null
  subscribe?(listener: () => void): () => void
}

export interface HostSessionStatsProjection extends HostSnapshotSource<unknown> {
  ttftMs: number
  ttftSteps: number
}

export interface HostTokenUsageProjection extends HostSnapshotSource<unknown> {
  [field: string]: unknown
}

/** One block of a step: reasoning, answer text, a tool call and its raw args. */
export interface HostChatBlock {
  kind?: string
  phase?: string
  name?: string
  text?: string
  argsRaw?: string
  callId?: string
  call?: { name: string, argsRaw: string }
  error?: { code?: string, message?: string, name?: string }
  meta?: unknown
  content?: { type?: string, text?: string }[]
}

/** A running or settled assistant step. */
export interface HostAssistantStep {
  status?: string
  step?: number
  blocks: HostChatBlock[]
  usage?: { outputTokens?: number, [field: string]: unknown }
}

interface HostStepData {
  get(kind: string): HostAssistantStep | undefined
}

export interface HostStep {
  data: HostStepData | Map<string, { blocks: HostChatBlock[] }>
}

export interface HostTurn {
  turn: number
  status?: string
  start?: { time: number }
  end?: { time: number, data: { reason: { kind?: string } } }
  steps: HostStep[]
}

export interface HostRunningCall extends HostChatBlock {
  turn: number
  name: string
  args?: unknown
}

export interface HostChatSnapshot {
  timeline: { turns: Map<number, HostTurn> }
  legacy?: { runningCalls?: HostRunningCall[] }
  navigation?: { items?(): unknown[] }
  nodes?: { values?(): HostChatNode[] }
}

/** One entry of ChatSnapshot.nodes.values() on DSH 0.4.0-alpha.1. */
export interface HostChatNode {
  kind?: string
  anchorSeq?: number
  visibility?: string
  data?: { root?: (HostChatBlock & { turn?: number, kind?: string }), [field: string]: unknown }
}

export interface HostChatTarget extends HostSnapshotSource<HostChatSnapshot> {
  runningCall?: HostRunningCall | null
  turnNavigation?: unknown
}

export interface HostSession {
  id: string
  projections?: { faceOf(name: string): HostSnapshotSource<unknown> | undefined }
}

export interface HostSessionsService {
  binding(sessionId: string): { session?: HostSession } | undefined | null
}

export interface HostUiSessionService {
  current?: { value?: { key?: string } }
}

export interface HostUiConversationService {
  binding(sessionId: string): { target(name: string): HostChatTarget | null }
}

export type HostText = (key: string, params?: Record<string, string | number>) => string

export interface HostLocaleService {
  bind(namespace: string): HostText
  getSnapshot?(): { active?: string } | null | undefined
  subscribe?(listener: () => void): () => void
  resolveText?(value: unknown, params?: Record<string, string | number>): unknown
}

/** One entry the client slot registry holds. */
export interface HostSlotEntry {
  component: unknown
  options?: { key?: string, id?: string, priority?: number, label?: string | (() => string) } | undefined
}

export interface HostSlotOptions {
  name?: string
  id?: string
  key?: string
  order?: number
  priority?: number
  label?(): string
}

export interface HostSlotsService {
  entries(name: string): readonly HostSlotEntry[]
  subscribe?(name: string, notify: () => void): () => void
  register?(name: string, entry: { component: unknown, options?: HostSlotOptions }): () => void
}

/** Permissive aliases for the remaining upstream service types the ported code mentions. */
export type HostAgentTeamsRemote = Record<string, unknown>
export type HostBundleListAnswer = Record<string, unknown>
export type HostConfigForm = Record<string, unknown>
export type HostConfigFormsService = Record<string, unknown>
export type HostInventoryAnswer = Record<string, unknown>
export type HostModelDirectoriesService = Record<string, unknown>
export type HostPluginBundle = Record<string, unknown>
export type HostSessionRenameAnswer = Record<string, unknown>
export type HostSessionStatusService = Record<string, unknown>
export type HostShortcutsService = Record<string, unknown>
export type HostSidebarPins = Record<string, unknown>
export type HostUiWorkspaceService = Record<string, unknown>
export type HostWorkspaceViewStore = Record<string, unknown>
export type HostWorkspacesService = Record<string, unknown>
export type HostOutlineTurn = HostTurn
