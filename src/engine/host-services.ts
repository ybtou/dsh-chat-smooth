/**
 * The host's client services, each read here once (D3): a feature asks for what
 * it does with a service, not for the service's name, so a host that renames one
 * is answered here.
 */

import type { HostConfigFormsService, HostLocaleService, HostServiceLookup } from '@dsh-chat-smooth/contracts/services'

/** The shell's language, and the namespaces it translates. */
export function hostLocale(lookup: HostServiceLookup | null | undefined): HostLocaleService | null {
  const locale = lookup?.get('locale') as HostLocaleService | undefined
  return locale ?? null
}

/** The host's settings-form service (`configForms`, D75); null where the host serves no namespaces to the browser. */
export function hostConfigForms(lookup: HostServiceLookup | null | undefined): HostConfigFormsService | null {
  const forms = lookup?.get('configForms') as HostConfigFormsService | undefined
  return typeof forms?.get === 'function' ? forms : null
}
