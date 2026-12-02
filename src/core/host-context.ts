import type { HostContext } from '@dsh-chat-smooth/engine/host'

/** The plugin context every late reader reaches, set once by the entry. */
export let hostCtx: HostContext | null = null

/**
 * Hand the entry's context to readers that run outside an install call: an
 * i18n read inside a slot render has no context of its own to pass, and the
 * shell's language is only reachable through this one.
 */
export function adoptHostContext(ctx: HostContext | null): void {
  hostCtx = ctx
}
