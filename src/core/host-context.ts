import type { HostContext } from '@dsh-chat-smooth/engine/host'

/** The plugin context every late reader reaches, set once by the entry. */
export let hostCtx: HostContext | null = null

/** Record the plugin context this generation runs under. */
export function setHostContext(ctx: HostContext | null) {
  hostCtx = ctx
}
