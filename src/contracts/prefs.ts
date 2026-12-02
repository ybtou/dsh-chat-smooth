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

/** The composer caret's motion: `typing` takes the caret over and glides every move, `off` leaves the browser's own. */
export const CARET_MOTION_OFF = 'off'
export const CARET_MOTION_TYPING = 'typing'
export const CARET_MOTIONS = [CARET_MOTION_TYPING, CARET_MOTION_OFF] as const

/** The release check: `on` asks the feed once per launch, `off` never does. */
export const CHAT_UPDATE_OFF = 'off'
export const CHAT_UPDATE_ON = 'on'
export const CHAT_UPDATE_MODES = [CHAT_UPDATE_ON, CHAT_UPDATE_OFF] as const

export const REASONING_DISPLAY_CONTINUOUS = 'continuous'
export const REASONING_DISPLAY_STEPPED = 'stepped'
export const REASONING_DISPLAY_COLLAPSED = 'collapsed'
export const REASONING_DISPLAYS = [REASONING_DISPLAY_CONTINUOUS, REASONING_DISPLAY_STEPPED, REASONING_DISPLAY_COLLAPSED] as const

interface BooleanSpec { readonly type: 'boolean', readonly default: boolean }
interface ChoiceSpec { readonly type: 'choice', readonly values: readonly string[], readonly default: string }

/** One preference's declaration: its type, its default and what its type adds to that. */
export type PrefSpec = BooleanSpec | ChoiceSpec

/** The six switches, in the order the settings rows read them. */
export const PREFS = {
  /** The fold's glide and the follow's slide stand under this one switch, the way the theme's chat area did. */
  chatAnimations: { type: 'boolean', default: true },
  chatReveal: { type: 'choice', values: CHAT_REVEAL_MODES, default: CHAT_REVEAL_ON },
  /** The composer's caret: drawn by this package and glided from place to place, or the browser's own. */
  caretMotion: { type: 'choice', values: CARET_MOTIONS, default: CARET_MOTION_TYPING },
  /** How a reasoning window shows its body: streaming, stepped by paragraph, or closed until asked. */
  reasoningDisplay: { type: 'choice', values: REASONING_DISPLAYS, default: REASONING_DISPLAY_STEPPED },
  answerAnchor: { type: 'boolean', default: false },
  /** Whether this package asks the feed for a later build and offers it. */
  chatUpdate: { type: 'choice', values: CHAT_UPDATE_MODES, default: CHAT_UPDATE_ON },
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
