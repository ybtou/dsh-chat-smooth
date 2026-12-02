/**
 * The banner a reader sees when the feed names a later version: one line, one
 * action and one way to close it. It is the only surface this package draws of
 * its own, so it sits in a fixed corner and takes no room from the conversation.
 */

import { UPDATE_BANNER_ATTR, UPDATE_BANNER_STATE_ATTR } from '../../constants'
import type { UpdateOutcome } from './apply'
import { copy } from './copy'

export interface UpdateBannerHooks {
  /** Move the profile's copy to the published version. */
  update(): Promise<UpdateOutcome>
  /** The reader closed the banner: this version is turned down. */
  dismiss(): void
}

/** What a path-installed copy needs run in its own folder. */
const MANUAL_COMMAND = 'git pull && npm run build'

/** The published version a banner was closed on. */
export function mountUpdateBanner(version: string, hooks: UpdateBannerHooks): () => void {
  const root = document.createElement('div')
  root.setAttribute(UPDATE_BANNER_ATTR, version)
  root.setAttribute(UPDATE_BANNER_STATE_ATTR, 'ready')
  root.setAttribute('role', 'status')

  const line = document.createElement('span')
  const action = document.createElement('button')
  action.type = 'button'
  const close = document.createElement('button')
  close.type = 'button'
  close.setAttribute('aria-label', copy('updateClose'))
  close.textContent = '\u00d7'
  root.append(line, action, close)

  const state = (next: string, text: string, label: string, disabled: boolean) => {
    root.setAttribute(UPDATE_BANNER_STATE_ATTR, next)
    line.textContent = text
    action.textContent = label
    action.disabled = disabled
  }

  const copyCommand = () => {
    const clipboard = navigator.clipboard
    if (typeof clipboard?.writeText !== 'function') return
    void clipboard.writeText(MANUAL_COMMAND)
  }

  const press = () => {
    action.onclick = press
    state('busy', copy('updateBusy', { version }), copy('updateAction'), true)
    hooks.update().then((outcome) => {
      if (outcome === 'updated') return state('done', copy('updateDone', { version }), copy('updateAction'), true)
      state('manual', copy('updateManual', { command: MANUAL_COMMAND }), copy('updateCopy'), false)
      action.onclick = copyCommand
    }, (error: unknown) => {
      const reason = error instanceof Error ? error.message : String(error)
      state('failed', copy('updateFailed', { reason }), copy('updateRetry'), false)
      action.onclick = press
    })
  }

  state('ready', copy('updateReady', { version }), copy('updateAction'), false)
  action.onclick = press
  close.onclick = () => {
    hooks.dismiss()
    root.remove()
  }

  document.body.append(root)
  return () => root.remove()
}
