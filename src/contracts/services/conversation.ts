import type { HostServiceLookup } from './lookup'
import type { HostSnapshotSource } from './snapshot'

/** One session's composer input and the skill catalog it lists (`conversation`, `remote.skills.list`). */

/** The `conversation` service: the composer input of one session's context. */
export interface HostConversationService {
  input: { for(ctx: HostServiceLookup): HostConversationInput }
}

/** One session's composer input: its draft, writing it back, and the actions a composer control presses. */
export interface HostConversationInput {
  state: HostSnapshotSource<{ draft: string }>
  setDraft(draft: string): void
  focus(): void
  /** `submit` follows the host send button's action on the current draft. */
  actions?: {
    submit?(): void
    addAttachments?(ids: string[]): void
  }
}

/** One skill of the open session's catalog. */
export interface HostSkill {
  name: string
  description?: string
}

/** The skill catalog's answer (`remote.skills.list`). */
export interface HostSkillListAnswer {
  ok?: boolean
  error?: { message?: string }
  value: { skills: HostSkill[] }
}

/** Assistant block kind and streamed text, where applicable. */
export interface HostStepBlock {
  kind: string
  /** The block's text so far, on a reasoning or an answer block. */
  text?: string
}

/** A running or settled assistant step: its status, its number in the turn, its blocks and its usage. */
export interface HostAssistantStep {
  status?: string
  step?: number
  blocks: HostStepBlock[]
  /** The step's own token usage, once the host reports it. */
  usage?: { outputTokens?: number, [field: string]: unknown }
}