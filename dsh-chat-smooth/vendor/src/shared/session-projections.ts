/**
 * Key-addressed read faces for a session's projections, narrowed to what the
 * ported chat-wait feature asks for. Upstream's shared module also reads prices
 * and token-usage figures for the composer; those are outside this plugin, so
 * the accessor returns null when a face is not present.
 */
import type { HostContext } from '@dsh-smooth-chat/engine/host'
import type { HostSnapshotSource, HostSessionsService } from '@dsh-smooth-chat/contracts/services'

/** The host's read faces for one session, or null when the host serves none. */
export function sessionProjectionFaces(ctx: HostContext | null, sessionId: string, keys: readonly string[]) {
  if (ctx === null || sessionId === '') return null
  const sessions = ctx.get('sessions') as HostSessionsService | undefined
  const binding = typeof sessions?.binding === 'function' ? sessions.binding(sessionId) : undefined
  const projections = binding?.session?.projections
  if (typeof projections?.faceOf !== 'function') return null
  const faces: Record<string, HostSnapshotSource<unknown>> = {}
  for (let i = 0; i < keys.length; i++) {
    const face = projections.faceOf(keys[i])
    if (face !== undefined) faces[keys[i]] = face
  }
  return faces
}
