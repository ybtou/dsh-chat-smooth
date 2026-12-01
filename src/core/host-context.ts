import type { HostContext } from '@dsh-chat-smooth/engine/host'
import { resetIdentity } from '../shared/identity'

export let hostCtx: HostContext | null = null

export function setHostContext(ctx: HostContext | null) {
  hostCtx = ctx
  resetIdentity()
}
