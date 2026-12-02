/**
 * The host's client services, each read here once (D3): a feature asks for what
 * it does with a service, not for the service's name, so a host that renames one
 * is answered here. The ones the contract does not type come back as HostValue.
 */

import type {HostBundleListAnswer, HostConfigFormsService,HostInventoryAnswer, HostLocaleService,HostPluginBundle, HostPluginManagerAnswer, HostServiceLookup, HostSession,HostSessionsService,HostSlotOptions, HostSlotsService,HostUiSessionService,HostWorkspaceViewStore } from '@dsh-chat-smooth/contracts/services'
import type { HostContext, HostFiber, HostValue } from './host-types'

/** The selected session id, as the host's `uiSession` service publishes it; null while the shell shows none. */
export function currentSessionId(ctx: HostContext): string | null {
  const key = hostUiSession(ctx)?.current?.value?.key
  return typeof key === 'string' ? key : null
}

/** The session the host binds to one id, or null while it binds none. */
export function sessionById(ctx: HostContext, sessionId: string): HostSession | null {
  const sessions = hostSessions(ctx)
  if (sessions === null) return null
  const binding = sessions.binding(sessionId)
  if (binding === undefined || binding === null) return null
  return binding.session === undefined ? null : binding.session
}

/** The session list, and the binding each session's chat is read through. */
export function hostSessions(lookup: HostServiceLookup | null | undefined): HostSessionsService | null {
  const sessions = lookup?.get('sessions') as HostSessionsService | undefined
  return sessions ?? null
}

/** The shown session's own state: which session it is, and how its turn is going. */
export function hostUiSession(lookup: HostServiceLookup | null | undefined): HostUiSessionService | null {
  const uiSession = lookup?.get('uiSession') as HostUiSessionService | undefined
  return uiSession ?? null
}

/** The shell's language, and the namespaces it translates. */
export function hostLocale(lookup: HostServiceLookup | null | undefined): HostLocaleService | null {
  const locale = lookup?.get('locale') as HostLocaleService | undefined
  return locale ?? null
}

/** The slot registry, read from the scope that injected it (D75). */
export function hostSlots(lookup: HostServiceLookup): HostSlotsService | null {
  const slots = lookup.get('slots') as HostSlotsService | undefined
  return slots ?? null
}

/** One component handed to a host slot, under the declaration it is registered with. */
export interface SlotEntry {
  options: HostSlotOptions & { name: string }
  component: unknown
}

/**
 * Run `use` with the slot registry once the host serves it, in the scope that injected it (D75): the plugin's own context does not hand the registry out. Disposing the returned scope runs the effects `use` registered; a host without late services has no registry and gets null.
 */
export function withSlots(ctx: HostContext, use: (slots: HostSlotsService, scope: HostContext) => void): HostFiber | null {
  if (typeof ctx.inject !== 'function') return null
  return ctx.inject(['slots'], scope => {
    const slots = hostSlots(scope)
    if (slots === null || typeof slots.inject !== 'function') return
    use(slots, scope)
  })
}

/** The client remote: the endpoint every service behind it is reached through. */
export function hostRemote(lookup: HostServiceLookup | null | undefined): HostValue {
  return lookup?.get('remote')
}

/** The session service behind the remote: the list, and the shown session. */
export function hostRemoteSession(lookup: HostServiceLookup | null | undefined): HostValue {
  return lookup?.get('remote.session')
}

/** The permission presets the host serves, behind the remote. */
export function hostRemotePermissionPresets(lookup: HostServiceLookup | null | undefined): HostValue {
  return lookup?.get('remote.permissionPresets')
}

/** The slot the workspace browser registers under, with the store it renders from. */
const WORKSPACE_VIEW_SLOT = 'sidebar.workspaces'

/**
 * The view store each slot registry last answered (or null for none), kept
 * until that registry announces a change to the browser's registration. A
 * registry that announces nothing is walked on every read. The key is the host's
 * registry object, so an entry goes with the registry it was read from.
 */
const workspaceViews = new WeakMap<HostSlotsService, HostWorkspaceViewStore | null>()
/** Active slot subscriptions invalidating `workspaceViews`, released when the generation ends. */
const workspaceViewStops = new Set<() => void>()

/** Walk the browser's registration for its store; null when that shape is absent. */
function findWorkspaceView(slots: HostSlotsService): HostWorkspaceViewStore | null {
  const entries = slots.entries(WORKSPACE_VIEW_SLOT)
  for (let i = 0; i < entries.length; i++) {
    const declaration = entries[i].store
    if (declaration === undefined) continue
    const view = declaration.create() as unknown as HostWorkspaceViewStore
    if (view === null || typeof view !== 'object') continue
    if (typeof view.getSnapshot !== 'function') continue
    if (typeof view.actions?.setArchivedFilter !== 'function' || typeof view.actions?.setGroupBy !== 'function') continue
    return view
  }
  return null
}

/**
 * The workspace browser's viewing store: the grouping and the archived filter behind the host's own view menu. The host registers its browser under `sidebar.workspaces` with a store whose `create` answers the rendered instance, so a write here is the menu's own. Null when that shape is absent, and the caller stays off rather than mounting a control that cannot drive the host (D12).
 *
 * The sidebar's passes read it every frame they run, so the walk is paid once per registration: the answer is kept until the registry says the browser's registration changed, and the subscription that says so ends with that one announcement.
 */
export function hostWorkspaceView(lookup: HostContext | null | undefined): HostWorkspaceViewStore | null {
  const slots = lookup === null || lookup === undefined ? null : hostSlots(lookup)
  if (slots === null) return null
  const kept = workspaceViews.get(slots)
  if (kept !== undefined) return kept
  const view = findWorkspaceView(slots)
  if (typeof slots.subscribe === 'function') {
    workspaceViews.set(slots, view)
    const release = () => {
      workspaceViews.delete(slots)
      workspaceViewStops.delete(release)
      stop()
    }
    const stop = slots.subscribe(WORKSPACE_VIEW_SLOT, release)
    workspaceViewStops.add(release)
  }
  return view
}

/** The shell's plugin page navigation. */
export function hostPluginNavigation(lookup: HostServiceLookup | null | undefined): HostValue {
  return lookup?.get('pluginNavigation')
}

/** The shell's panel layout. */
export function hostLayout(lookup: HostServiceLookup | null | undefined): HostValue {
  return lookup?.get('layout')
}

/** The installed plugin inventory, behind the remote; read only by profileBundles, so it stays out of the access surface. */
function hostRemotePluginInventory(lookup: HostServiceLookup | null | undefined): HostValue {
  return lookup?.get('remote.pluginInventory')
}

/** The plugin manager behind the remote; read only by profileBundles, so it stays out of the access surface. */
function hostRemotePluginManager(lookup: HostServiceLookup | null | undefined): HostValue {
  return lookup?.get('remote.pluginManager')
}

/**
 * The bundles the profile carries, those that loaded: the inventory is read first because the manager Remote is mounted whether or not a profile is managed, and only the inventory says whether one is.
 * @returns null where the host carries neither service; otherwise a promise for the list, rejected when either service answers with an error.
 */
export function profileBundles(lookup: HostServiceLookup | null | undefined): Promise<HostPluginBundle[]> | null {
  const inventory = hostRemotePluginInventory(lookup)
  const manager = hostRemotePluginManager(lookup)
  if (!inventory || !manager) return null
  return inventory.list().then((answer: HostInventoryAnswer) => {
    if (!answer.ok) throw new Error(answer.error?.message ?? 'the plugin inventory answered without a reason')
    if (answer.value.managementAvailable !== true) return []
    return manager.listBundles().then((bundles: HostBundleListAnswer) => {
      if (!bundles.ok) throw new Error(bundles.error?.message ?? 'the plugin manager answered without a reason')
      return bundles.value.filter((bundle) => bundle.error === undefined)
    })
  })
}

/** What one update left behind: the build approvals the profile still asks for. */
export interface BundleUpdateAnswer {
  /** `allowBuilds` keys the profile marked undecided; empty where the run needed none. */
  pendingBuilds: string[]
}

/** How one update names its target: a registry version, or a Git spec pinned to a commit. */
export interface BundleUpdateOptions {
  /** The spec a Git copy moves to; the manager refuses a copy whose spec it cannot pin. */
  spec?: string
  /** `allowBuilds` keys approved before the run, so a Git copy's build scripts execute. */
  approvedBuilds?: string[]
}

/**
 * Move the profile's copy of one bundle to `version` through the plugin manager.
 *
 * A Git copy names no version the manager can read, so its spec arrives beside the
 * version, pinned to the commit that carries it. A copy whose build scripts the
 * profile has not approved yet answers with those keys instead of moving: the
 * caller approves them and asks again.
 * @returns null where the host carries no manager, otherwise a promise settling once the manager answered; a refusal rejects with the manager's own reason.
 */
export function updateProfileBundle(lookup: HostServiceLookup | null | undefined, name: string, version: string, options?: BundleUpdateOptions): Promise<BundleUpdateAnswer> | null {
  const manager = hostRemotePluginManager(lookup)
  if (!manager || typeof manager.updateBundle !== 'function') return null
  let started: Promise<HostPluginManagerAnswer>
  try {
    started = Promise.resolve(manager.updateBundle(name, version, options))
  } catch (error) {
    return Promise.reject(error)
  }
  return started.then((answer) => {
    if (answer?.ok === false) throw new Error(answer.error?.message ?? 'the plugin manager answered without a reason')
    const asked = answer?.value?.result?.pendingBuilds
    const pendingBuilds = Array.isArray(asked) ? asked.filter((key): key is string => typeof key === 'string') : []
    return { pendingBuilds }
  })
}

/** The skill catalog behind the remote. */
export function hostRemoteSkills(lookup: HostServiceLookup | null | undefined): HostValue {
  return lookup?.get('remote.skills')
}

/** The host's settings-form service (`configForms`, D75); null where the host serves no namespaces to the browser. */
export function hostConfigForms(lookup: HostServiceLookup | null | undefined): HostConfigFormsService | null {
  const forms = lookup?.get('configForms') as HostConfigFormsService | undefined
  return typeof forms?.get === 'function' ? forms : null
}
