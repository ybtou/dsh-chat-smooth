/**
 * The version section this package draws on its own detail page: the version
 * the profile carries, the one the remote publishes, and the one action that
 * moves the copy when the host can move it.
 *
 * The host draws no section of its own for a copy installed from a Git branch,
 * because it cannot move that copy; here the reader is told what stands and
 * what to run, which is the answer such a page owes them.
 */

import * as React from 'react'
import type { HostContext } from '@dsh-chat-smooth/engine/host'
import { profileBundles } from '@dsh-chat-smooth/engine/host-services'
import { PACKAGE_NAME, UPDATE_SECTION_ATTR } from '../../../constants'
import { applyUpdate } from '../apply'
import { copy } from '../copy'
import { installedVersion } from '../installed'
import { knownVersion } from '../known'
import { readCopyAddress, readStanding } from './offer'
import type { CopyAddress, UpdateStanding } from './offer'
import { fetchRemoteRelease } from './remote'

const h = React.createElement

/** The subject a detail page hands a section: the bundle the page is about. */
export interface DetailSectionProps {
  readonly subject?: { readonly kind?: string, readonly pkg?: { readonly name?: string } }
}

/** One check's answer: where the copy came from, and what stands against the remote. */
interface Inspection {
  readonly address: CopyAddress
  readonly standing: UpdateStanding
}

async function inspectCopy(ctx: HostContext, signal: AbortSignal): Promise<Inspection> {
  const bundles = await profileBundles(ctx)
  if (bundles === null) throw new Error(copy('detailNoManager'))
  const own = bundles.find((bundle) => bundle.name === PACKAGE_NAME)
  if (own === undefined) throw new Error(copy('detailNotInstalled'))
  const address = readCopyAddress(own)
  const release = await fetchRemoteRelease(signal)
  return { address, standing: readStanding(address, release) }
}

/**
 * Build the component once, so React keeps its state while the page re-renders.
 * The host context arrives through this closure: a slot component is rendered
 * with the subject alone.
 */
export function createDetailSection(ctx: HostContext) {
  return function UpdateSection(props: DetailSectionProps) {
    const mine = props.subject?.kind === 'bundle' && props.subject.pkg?.name === PACKAGE_NAME
    const [phase, setPhase] = React.useState<'checking' | 'ready' | 'failed'>('checking')
    const [inspection, setInspection] = React.useState<Inspection | null>(null)
    const [error, setError] = React.useState('')
    const [tick, setTick] = React.useState(0)
    const [busy, setBusy] = React.useState(false)
    const [notice, setNotice] = React.useState('')

    React.useEffect(() => {
      if (!mine) return undefined
      const controller = new AbortController()
      let dropped = false
      setPhase('checking')
      setNotice('')
      inspectCopy(ctx, controller.signal).then((found) => {
        if (dropped) return
        setInspection(found)
        setPhase('ready')
      }, (reason: unknown) => {
        if (dropped) return
        setError(reason instanceof Error ? reason.message : String(reason))
        setPhase('failed')
      })
      return () => {
        dropped = true
        controller.abort()
      }
    }, [mine, tick])

    if (!mine) return null

    const standing = inspection === null ? null : inspection.standing
    const current = inspection?.address.installed ?? installedVersion() ?? '\u2014'
    const latest = standing === null || standing.kind === 'unknown' ? knownVersion() : standing.latest

    const press = () => {
      if (standing === null || standing.kind !== 'ready') return
      const target = standing
      setBusy(true)
      setNotice('')
      applyUpdate(ctx, target.latest, target.spec ?? undefined).then((outcome) => {
        setBusy(false)
        setNotice(outcome === 'updated' ? copy('detailDone', { version: target.latest }) : copy('detailManual'))
      }, (reason: unknown) => {
        setBusy(false)
        setNotice(copy('detailFailed', { reason: reason instanceof Error ? reason.message : String(reason) }))
      })
    }

    const writeCommand = (command: string) => {
      const writer = navigator.clipboard
      if (typeof writer?.writeText === 'function') void writer.writeText(command)
    }

    const rows = [
      h('div', { key: 'current', className: 'dsh-claude-update-row' },
        h('span', { className: 'dsh-claude-update-label' }, copy('detailCurrent')),
        h('span', { className: 'dsh-claude-update-value' }, current)),
      h('div', { key: 'latest', className: 'dsh-claude-update-row' },
        h('span', { className: 'dsh-claude-update-label' }, copy('detailLatest')),
        h('span', { className: 'dsh-claude-update-value' }, latest ?? copy('detailUnknown'))),
    ]

    const body: React.ReactNode[] = []
    if (phase === 'checking') {
      body.push(h('p', { key: 'line', className: 'dsh-claude-update-line' }, copy('detailChecking')))
    } else if (phase === 'failed') {
      body.push(h('p', { key: 'line', className: 'dsh-claude-update-line' }, copy('detailCheckFailed', { reason: error })))
    } else if (standing !== null) {
      if (standing.kind === 'unknown') {
        body.push(h('p', { key: 'line', className: 'dsh-claude-update-line' }, copy('detailUnknown')))
      } else if (standing.kind === 'current') {
        body.push(h('p', { key: 'line', className: 'dsh-claude-update-line' }, copy('detailUpToDate')))
      } else if (standing.kind === 'ahead') {
        body.push(h('p', { key: 'line', className: 'dsh-claude-update-line' }, copy('detailAhead', { version: standing.latest })))
      } else if (standing.kind === 'ready') {
        const version = standing.latest
        body.push(h('div', { key: 'action', className: 'dsh-claude-update-actions' },
          h('button', {
            type: 'button',
            className: 'dsh-claude-update-action',
            disabled: busy,
            onClick: press,
          }, busy ? copy('detailBusy', { version }) : copy('detailUpdate', { version }))))
      } else {
        const source = inspection?.address.source ?? ''
        const command = standing.command
        const line = standing.reason === 'path'
          ? copy('detailPath', { command: command ?? '' })
          : copy('detailBranch', { source, command: command ?? '' })
        body.push(h('p', { key: 'line', className: 'dsh-claude-update-line' }, line))
        if (command !== null) {
          body.push(h('div', { key: 'command', className: 'dsh-claude-update-command' },
            h('code', null, command),
            h('button', { type: 'button', className: 'dsh-claude-update-copy', onClick: () => writeCommand(command) }, copy('detailCopy'))))
        }
      }
    }
    if (notice !== '') body.push(h('p', { key: 'notice', className: 'dsh-claude-update-line' }, notice))

    return h('div', { className: 'dsh-claude-update-section', [UPDATE_SECTION_ATTR]: '' },
      h('div', { className: 'dsh-claude-update-head' },
        h('span', { className: 'dsh-claude-update-title' }, copy('detailTitle')),
        h('button', {
          type: 'button',
          className: 'dsh-claude-update-recheck',
          disabled: phase === 'checking' || busy,
          onClick: () => setTick((value) => value + 1),
        }, copy('detailRecheck'))),
      h('div', { className: 'dsh-claude-update-card' }, rows, body))
  }
}
