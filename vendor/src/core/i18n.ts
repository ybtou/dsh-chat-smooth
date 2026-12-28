/**
 * Copy helpers for the ported upstream features. Upstream's i18n binds the
 * host's locale service and settings form; this plugin keeps the bundled copy
 * tables and resolves the active language from the host when it is available.
 */
import { hostLocale } from '@dsh-smooth-chat/engine/host'
import type { HostContext } from '@dsh-smooth-chat/engine/host'
import type { HostText } from '@dsh-smooth-chat/contracts/services'

export type CopyParams = Record<string, string | number>
export type CopyPair = Readonly<Record<string, string>>
export type CopyEntries = Readonly<Record<string, CopyPair>>
export const COPY_FALLBACK_LOCALE = 'en'

/** The active host locale, or the document's language when no ctx is passed, or the bundled fallback. */
export function activeLocale(ctx?: HostContext | null): string {
  if (ctx !== null && ctx !== undefined) {
    try {
      const active = hostLocale(ctx)?.getSnapshot?.()?.active
      if (typeof active === 'string' && active) return active
    } catch {
      // Fall through to the document's language below.
    }
  }
  try {
    const lang = typeof document !== 'undefined' ? document.documentElement?.lang : undefined
    if (typeof lang === 'string' && lang) return lang
  } catch {
    // Fall through to the bundled fallback below.
  }
  return COPY_FALLBACK_LOCALE
}

/**
 * The host's chat copy seat. The waiting line stands only while this answers a
 * translate function: the line replaces the host's own running words and needs
 * the host's own strings for them, so a host without a locale service gets its
 * row back untouched.
 */
export function hostChatSeat(ctx?: HostContext | null): HostText | null {
  if (ctx === null || ctx === undefined) return null
  try {
    const locale = hostLocale(ctx)
    return typeof locale?.bind === 'function' ? locale.bind('chat') : null
  } catch {
    return null
  }
}

/** A missing translation or an unchanged key uses `fallback`. */
export function hostChatCopy(key: string, fallback: string, ctx?: HostContext | null) {
  const text = hostChatSeat(ctx)?.(key)
  return typeof text === 'string' && text !== '' && text !== key ? text : fallback
}

function fillTemplate(text: string, params?: CopyParams) {
  if (!params) return text
  return text.replace(/\{(\w+)\}/g, (match, name: string) => Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match)
}

/** Pick the active locale, its language prefix, then the fallback. */
export function localized(pair: Record<string, unknown> | null | undefined, ctx?: HostContext | null, fallback: string = COPY_FALLBACK_LOCALE) {
  if (!pair || typeof pair !== 'object') return ''
  const loc = activeLocale(ctx)
  const text = pair[loc]
  if (typeof text === 'string' && text) return text
  const prefix = loc.includes('-') ? loc.split('-')[0] : loc.includes('_') ? loc.split('_')[0] : ''
  const prefixed = prefix ? pair[prefix] : undefined
  if (typeof prefixed === 'string' && prefixed) return prefixed
  const backstop = pair[fallback]
  if (typeof backstop === 'string' && backstop) return backstop
  return ''
}

/** Resolve one copy key; an unknown key stays visible as a diagnostic. */
export function featureCopy(entries: CopyEntries, key: string, params?: CopyParams, ctx?: HostContext | null) {
  const pair = entries[key]
  return fillTemplate(pair === undefined ? key : localized(pair, ctx), params)
}

/** Bind a feature's bundled copy table. */
export function createCopy<C extends CopyEntries>(entries: C, ctx?: HostContext | null) {
  return (key: keyof C & string, params?: CopyParams) => featureCopy(entries, key, params, ctx)
}

/** Copy in an explicit locale (used by account-independent lines). */
export function copyIn(entries: CopyEntries, key: string, locale: string, params?: CopyParams) {
  const pair = entries[key]
  const text = pair === undefined ? '' : (pair[locale] || pair[COPY_FALLBACK_LOCALE] || '')
  return fillTemplate(text === '' ? key : text, params)
}
