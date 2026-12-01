/**
 * The install: the page stamp, the token and feature sheets, the host's
 * settings form, then every feature the preferences and the peers allow, and
 * the scheduler over them. A preference flip starts or stops one feature in
 * place; the teardown takes the whole generation down in reverse.
 */

import type { HostContext } from '@dsh-chat-smooth/engine/host'
import { reportFeatureFailure } from '@dsh-chat-smooth/engine/scheduler'
import { PACKAGE_NAME, STYLE_STAMP_ATTR, VERSION_ATTR } from '../constants'
import { FEATURES } from '../features'
import { MAIN_SHEETS } from '../features/sheets'
import { peerPresent } from './peer-plugin'
import { peerThemePresent } from './coexist'
import { handleName } from './feature'
import type { Feature } from './feature'
import { adoptPrefs, adoptSettingsForm, clearPrefsAttributes, disposePrefsBinding, prefs, subscribePrefs } from './prefs'
import { installScheduler } from './scheduler'
import type { HandleName, Ui } from './handles'
import { mountMainStylesheet, parkForeignSheets } from './stylesheet'

/** Whether the preferences and the peers let this feature install right now. */
function wanted(feature: Feature) {
  if (feature.yieldsTo !== undefined && peerPresent(feature.yieldsTo)) return false
  // Beside the theme package only the long-conversation layout stands: the two
  // would otherwise animate and pin the same rows.
  if (peerThemePresent() && handleName(feature) !== 'rowSkip') return false
  if (feature.pref === undefined) return true
  const value = prefs[feature.pref]
  if (feature.prefValues === undefined) return value !== false
  return typeof value === 'string' && feature.prefValues.includes(value)
}

/**
 * Install this plugin's page side.
 *
 * @returns the teardown: every feature stopped in reverse install order, the
 *     scheduler, the form binding, the body attributes and the sheets.
 */
export function installChatMotion(ctx: HostContext) {
  parkForeignSheets()
  document.body.setAttribute(STYLE_STAMP_ATTR, PACKAGE_NAME)
  const version = (globalThis as { __dshChatSmoothVersion?: string }).__dshChatSmoothVersion
  if (version !== undefined) document.body.setAttribute(VERSION_ATTR, version)
  adoptPrefs(prefs)
  const stopSheet = mountMainStylesheet(MAIN_SHEETS)
  adoptSettingsForm(ctx)

  const order = [...FEATURES].sort((left, right) => left.order - right.order)
  const stops = new Map<HandleName, () => void>()
  const ui: Ui = { retire: name => stop(name as HandleName) }
  let schedulerStop: (() => void) | null = null
  let released = false

  function start(feature: Feature) {
    const name = handleName(feature)
    if (stops.has(name) || feature.install === undefined) return
    let installed: (() => void) | void
    try {
      installed = feature.install(ctx, ui)
    } catch (error) {
      reportFeatureFailure(name, error)
      return
    }
    const own = installed ?? (() => {})
    stops.set(name, () => {
      try {
        own()
      } catch (error) {
        reportFeatureFailure(name, error)
      }
      delete ui[name]
    })
  }

  function stop(name: HandleName) {
    const own = stops.get(name)
    if (own === undefined) return
    stops.delete(name)
    own()
  }

  /** Start or stop every feature the preferences moved, then hand the page one pass. */
  function reconcile() {
    if (released) return
    for (const feature of order) {
      const name = handleName(feature)
      if (wanted(feature)) start(feature)
      else stop(name)
    }
  }

  reconcile()
  // The scheduler reads every declared handle and skips the ones a switch left
  // off, so its name list is fixed at install time.
  schedulerStop = installScheduler(ctx, ui, order.map(handleName))
  const unsubscribe = subscribePrefs(reconcile)

  return function teardown() {
    if (released) return
    released = true
    unsubscribe()
    schedulerStop?.()
    schedulerStop = null
    for (const name of [...stops.keys()].reverse()) stop(name)
    disposePrefsBinding()
    clearPrefsAttributes()
    document.body.removeAttribute(STYLE_STAMP_ATTR)
    stopSheet()
  }
}
