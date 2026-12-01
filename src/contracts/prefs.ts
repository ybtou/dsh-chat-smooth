/**
 * The preferences this plugin reads: one switch per chat-area feature. The keys
 * belong to this package, so a theme package's own table never collides with
 * them.
 *
 * The host form stays permissive about what it stores; every value is narrowed
 * here and anything unreadable reads as its default, so a stale entry never
 * keeps the plugin from starting.
 */

export const CHAT_REVEAL_OFF = 'off'
export const CHAT_REVEAL_ON = 'on'
export const CHAT_REVEAL_MODES = [CHAT_REVEAL_ON, CHAT_REVEAL_OFF] as const

export const REASONING_DISPLAY_CONTINUOUS = 'continuous'
export const REASONING_DISPLAY_STEPPED = 'stepped'
export const REASONING_DISPLAY_COLLAPSED = 'collapsed'
export const REASONING_DISPLAYS = [REASONING_DISPLAY_CONTINUOUS, REASONING_DISPLAY_STEPPED, REASONING_DISPLAY_COLLAPSED] as const

export const TURN_NAV_POSITION_LEFT_TOP = 'left-top'
export const TURN_NAV_POSITION_LEFT_CENTER = 'left-center'
export const TURN_NAV_POSITION_RIGHT_CENTER = 'right-center'
export const TURN_NAV_POSITIONS = [TURN_NAV_POSITION_LEFT_TOP, TURN_NAV_POSITION_LEFT_CENTER, TURN_NAV_POSITION_RIGHT_CENTER] as const

interface BooleanSpec { readonly type: 'boolean', readonly default: boolean }
interface ChoiceSpec { readonly type: 'choice', readonly values: readonly string[], readonly default: string }

/** One preference's declaration: its type, its default and what its type adds to that. */
export type PrefSpec = BooleanSpec | ChoiceSpec

/** The five switches, in the order the settings rows read them. */
export const PREFS = {
  /** The fold's glide and the follow's slide stand under this one switch, the way the theme's chat area did. */
  chatAnimations: { type: 'boolean', default: true },
  chatReveal: { type: 'choice', values: CHAT_REVEAL_MODES, default: CHAT_REVEAL_ON },
  /** How a reasoning window shows its body: streaming, stepped by paragraph, or closed until asked. */
  reasoningDisplay: { type: 'choice', values: REASONING_DISPLAYS, default: REASONING_DISPLAY_STEPPED },
  answerAnchor: { type: 'boolean', default: false },
  turnNavPosition: { type: 'choice', values: TURN_NAV_POSITIONS, default: TURN_NAV_POSITION_LEFT_TOP },
} as const satisfies Record<string, PrefSpec>

/** One preference's key. */
export type PrefKey = keyof typeof PREFS

/** One preference's value type, from its declaration. */
type SpecValue<S> =
  S extends { readonly type: 'boolean' } ? boolean :
    S extends { readonly type: 'choice', readonly values: readonly (infer V)[] } ? V :
      never

/** The preference object the browser half holds; choice fields keep their value unions. */
export type Prefs = { [K in PrefKey]: SpecValue<typeof PREFS[K]> }

/** Every preference's shipped default, from the table above. */
export const PREF_DEFAULTS = Object.freeze(Object.fromEntries(
  Object.entries(PREFS).map(([key, spec]) => [key, spec.default]),
)) as unknown as Prefs

/** One preference's value, clamped to its declaration; anything unreadable reads as the default. */
function clampPref(spec: PrefSpec, raw: unknown): string | boolean {
  switch (spec.type) {
    case 'boolean': return typeof raw === 'boolean' ? raw : spec.default
    case 'choice': return typeof raw === 'string' && spec.values.includes(raw) ? raw : spec.default
  }
}

/** Clamp every host field to its declaration; unreadable values use defaults. */
export function clampPrefs(value: unknown): Prefs {
  const section: Record<string, unknown> = value !== null && typeof value === 'object' ? value as Record<string, unknown> : {}
  const out: Record<string, string | boolean> = {}
  for (const [key, spec] of Object.entries(PREFS) as [PrefKey, PrefSpec][]) out[key] = clampPref(spec, section[key])
  return out as unknown as Prefs
}
