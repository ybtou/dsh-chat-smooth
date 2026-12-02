/**
 * Minimal host service shapes the skin uses, checked against live hosts (D3, D92).
 * `ctx.get` may return undefined for an unmounted service; callers must keep that boundary (D12).
 *
 * One file per host service family under `./services/`; this module only names them for readers.
 */

export type * from './services/conversation'
export type * from './services/locale'
export type * from './services/lookup'
export type * from './services/models'
export type * from './services/permissions'
export type * from './services/plugins'
export type * from './services/sessions'
export type * from './services/settings'
export type * from './services/slots'
export type * from './services/snapshot'
export type * from './services/workspaces'