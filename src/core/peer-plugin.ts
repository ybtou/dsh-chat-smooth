import { REWIND_PEER_SHEET_SELECTOR } from '@dsh-chat-smooth/contracts/dom'
import { REWIND_PEER_PACKAGE } from '@dsh-chat-smooth/contracts/session-rewind'
import type { PeerPlugin } from './feature'

/**
 * Other plugins that own behaviour this skin also carries. dsh-chat-ux owns the
 * ported chat interactions (D74); dsh-rewind owns the rewind write actions and
 * their checkpoints (D111). Each answer is read when it is asked for: the boot
 * list covers startup, the live stylesheet covers later mounts and hot reloads.
 */
interface PeerMarks {
  /** The plugin's id, as its entry appears in the boot list. */
  entry: string
  /** Whether its browser half has its stylesheet mounted right now. */
  live(): boolean
}

const PEERS: Readonly<Record<PeerPlugin, PeerMarks>> = {
  'dsh-chat-ux': { entry: 'dsh-chat-ux', live: () => document.getElementById('dsh-chat-ux-style') !== null },
  'dsh-rewind': { entry: REWIND_PEER_PACKAGE, live: () => document.head.querySelector(REWIND_PEER_SHEET_SELECTOR) !== null },
}

/** The boot list's answer for each plugin, read once: the list is fixed for the page's life. */
const entrySeen = new Map<PeerPlugin, boolean>()

/** Whether the boot list names this plugin's entry. */
function bootListNames(plugin: PeerPlugin) {
  const seen = entrySeen.get(plugin)
  if (seen !== undefined) return seen
  const entries = window.__DSH_BOOT__?.entries
  const named = Array.isArray(entries)
    && entries.some(entry => typeof entry?.id === 'string' && entry.id.includes(PEERS[plugin].entry))
  entrySeen.set(plugin, named)
  return named
}

/** Whether a plugin that owns behaviour this skin also carries is on the page right now. */
export function peerPresent(plugin: PeerPlugin) {
  return PEERS[plugin].live() || bootListNames(plugin)
}
declare global {
  interface Window {
    /** The host's boot list: the plugin entries this page loaded. */
    __DSH_BOOT__?: { entries?: readonly { id?: string }[] }
  }
}
