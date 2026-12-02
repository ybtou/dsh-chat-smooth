/**
 * Where this page's own copy came from, and what the published release says
 * about moving it.
 *
 * The host reports the spec the profile saved (`source`) and how far it can move
 * that copy (`update`): a registry dependency to a published version, a Git spec
 * pinned to a full commit to another commit. A Git spec saved as a branch or tag
 * carries neither, because re-installing it could not restore the version it
 * replaced — the host refuses it, and the copy is left to the reader.
 *
 * Only what the project publishes counts here: the newest GitHub release and the
 * registry's `latest` tag. A commit that no release carries is not a version a
 * reader can install, so it is never offered.
 */

import type { HostPluginBundle } from '@dsh-chat-smooth/contracts/services'
import { isNewerVersion } from '../feed'
import { latestVersion } from './remote'
import type { RemoteRelease } from './remote'

/** How the profile holds this package. */
export type CopyOrigin =
  /** A registry dependency named by this package's own name. */
  | 'registry'
  /** A Git spec pinned to a full commit. */
  | 'git-commit'
  /** A Git spec saved as a branch, a tag or a range: the host updates none of these. */
  | 'git-branch'
  /** A local path (`link:`), which the host does not manage at all. */
  | 'path'

/** The copy the profile declares, as far as its own spec says. */
export interface CopyAddress {
  readonly origin: CopyOrigin
  /** The spec the profile saved, absent where the host reported none. */
  readonly source: string | null
  /** The commit a pinned Git spec names, lower-cased. */
  readonly commit: string | null
  /** The version the profile's copy declares. */
  readonly installed: string | null
}

/** Why the host cannot move this copy from here. */
export type HintReason =
  /** The spec is a branch, tag or range. */
  | 'git-branch'
  /** The copy is a local path. */
  | 'path'

/** What the section says and offers once the remote answered. */
export type UpdateStanding =
  /** The remote named no published version to compare against. */
  | { readonly kind: 'unknown' }
  /** The copy already carries the newest published version. */
  | { readonly kind: 'current', readonly latest: string }
  /** The copy runs a version newer than anything published. */
  | { readonly kind: 'ahead', readonly latest: string }
  /** The host can move the copy here, to a version and, for a Git copy, to a commit. */
  | { readonly kind: 'ready', readonly latest: string, readonly spec: string | null }
  /** The copy is left to the reader, who is given the command and the reason. */
  | { readonly kind: 'hint', readonly reason: HintReason, readonly command: string | null, readonly latest: string }

const COMMIT_TAIL = /#([0-9a-f]{40})$/i
/** A spec a package manager resolves to a repository rather than a folder. */
const GIT_SOURCE = /^(?:github:|git\+|git:|https?:\/\/|ssh:\/\/|git@)/i
const PATH_SOURCE = /^(?:link:|file:|\.{1,2}[\\/]|[A-Za-z]:[\\/]|[\\/]|~[\\/])/

/** What a path-installed copy needs run in its own folder. */
export const PATH_COMMAND = 'git pull && npm run build'

/**
 * Read the spec the profile saved and what its shape lets the host do with it.
 * `update` answers for the two shapes the host manages; the rest is read from the spec.
 */
export function readCopyAddress(bundle: HostPluginBundle): CopyAddress {
  const source = typeof bundle.source === 'string' && bundle.source.trim() !== '' ? bundle.source.trim() : null
  const commit = source === null ? null : (COMMIT_TAIL.exec(source)?.[1].toLowerCase() ?? null)
  const installed = typeof bundle.version === 'string' && bundle.version.trim() !== '' ? bundle.version.trim() : null
  if (bundle.update === 'registry') return { origin: 'registry', source, commit: null, installed }
  if (bundle.update === 'git') return { origin: 'git-commit', source, commit, installed }
  if (source !== null && GIT_SOURCE.test(source)) return { origin: commit === null ? 'git-branch' : 'git-commit', source, commit, installed }
  if (source !== null && !PATH_SOURCE.test(source)) return { origin: 'registry', source, commit: null, installed }
  return { origin: 'path', source, commit, installed }
}

/** The same spec with its tail replaced by `commit`: the form the host moves a Git copy to. */
export function pinnedSpec(source: string, commit: string): string {
  return `${source.replace(/#.*$/, '')}#${commit}`
}

/** What the reader runs in the profile directory to pin a branch copy to the release's commit. */
function pinCommand(address: CopyAddress, commit: string): string | null {
  return address.source === null ? null : `pnpm add ${pinnedSpec(address.source, commit)}`
}

/**
 * What the reader runs where the release's commit could not be read: a package
 * manager resolves a semver selector against the repository's tags by itself.
 */
function rangeCommand(address: CopyAddress, version: string): string | null {
  return address.source === null ? null : `pnpm add ${address.source.replace(/#.*$/, '')}#semver:^${version}`
}

/**
 * Compare the copy with what the project published, for the one question the
 * section answers: can the host move it, is it already there, or does the reader
 * move it.
 */
export function readStanding(address: CopyAddress, remote: RemoteRelease): UpdateStanding {
  const latest = latestVersion(remote)
  const installed = address.installed
  if (latest === null || installed === null) return { kind: 'unknown' }
  if (isNewerVersion(installed, latest)) return { kind: 'ahead', latest }
  if (!isNewerVersion(latest, installed)) return { kind: 'current', latest }
  const commit = remote.releaseCommit
  if (address.origin === 'registry') return { kind: 'ready', latest, spec: null }
  if (address.origin === 'git-commit') {
    const spec = commit === null || address.source === null ? null : pinnedSpec(address.source, commit)
    if (spec !== null && address.commit !== commit) return { kind: 'ready', latest, spec }
    return { kind: 'hint', reason: 'git-branch', command: rangeCommand(address, latest), latest }
  }
  if (address.origin === 'git-branch') {
    const command = commit === null ? rangeCommand(address, latest) : pinCommand(address, commit)
    return { kind: 'hint', reason: 'git-branch', command, latest }
  }
  return { kind: 'hint', reason: 'path', command: PATH_COMMAND, latest }
}
