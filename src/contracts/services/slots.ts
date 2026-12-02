import type { HostSnapshotSource } from './snapshot'

/** The slot registry, the sidebar's panels and pins, and the shortcut catalog (`slots`, `shortcuts`). */

/** `inject` waits for slot declaration; both registration calls return their undo function (D76). */
export interface HostSlotsService {
  entries(key: string): HostSlotRegistration[]
  /** The entries a list slot renders: one per id, the winner of each, as its owner reads them. */
  entriesOfSlot(key: string): HostSlotRegistration[]
  inject(key: string, callback: () => (() => void) | void): () => void
  register(options: HostSlotOptions, component: unknown): () => void
  /** Subscribe to registration changes for one slot key; absent on stand-in doubles that never mutate it. */
  subscribe?(key: string, listener: () => void): () => void
}

/** One entry's own declaration: the slot it fills, the key or id it stands under, and where it stands among the others. */
export interface HostSlotOptions {
  name?: string
  id?: string
  key?: string
  order?: number
  priority?: number
  locale?: string
  label?(): string
}

/** The sidebar's pin list, as its registration's business face hands it out: the unpinned panel ids (held in memory until the host plugin reloads) and the one write. */
export interface HostSidebarPins {
  unpinned: HostSnapshotSource<readonly string[]>
  setPinned(id: string, pinned: boolean): void
}

/** One registered slot entry: how it was declared, the component the owner renders, and the store it hands out. */
export interface HostSlotRegistration {
  /** A label is a string or a thunk the owner re-reads on every projection, so it follows the locale. */
  options: { id?: string, label?: string | (() => string), priority?: number }
  /** The React component the slot's owner renders for this entry. */
  component?: unknown
  /** The dictionary namespace the owner binds into the entry's `t` prop. */
  locale?: string
  store?: { create(): HostSlotStore }
  /** The registrant's business face; a session-scoped slot hands it the session id, and the sidebar's carries its pin list. */
  inject?(sessionId?: string): Record<string, unknown> & {
    setPinned?: unknown
    hooks?: Record<string, unknown> & { entryPins?: unknown }
    keyedHooks?: Record<string, unknown>
  }
}

/** One customizable panel, as the sidebar's More menu hands it to its rows; Plugins is never one. */
export interface HostPanelActionEntry {
  id: string
  label: string
  pinned: boolean
  active?: boolean
}

/** A slot's own store, as far as the palette presses it (the shortcut reference). */
export interface HostSlotStore {
  actions: { open(): void, search(query: string): void }
}

/** One shortcut row: its command id, its label, its keycaps and its aliases. */
export interface HostShortcutRow {
  id: string
  label?: string
  /** The keycaps the command answers to; empty where the host names none. */
  keys: string[]
  aliases?: string[]
}

/** The `shortcuts` service: the command catalog and the fixed one. */
export interface HostShortcutsService {
  catalog: HostSnapshotSource<HostShortcutRow[]>
  fixedCatalog: HostSnapshotSource<HostShortcutRow[]>
}