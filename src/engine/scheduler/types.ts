import { skin } from '../skin'

/**
 * The hooks a feature handle may carry, and the shapes the skin hands the
 * scheduler: the engine knows the contract, the features know their own work.
 */

/** Why the scheduler asks a feature to close. Features ignore the reasons they do not act on. */
export type CloseReason = 'outside' | 'escape' | 'composer'

/** What moved the viewport's boxes in one coalesced frame: a resize, or only scrolls. */
export type ViewportReason = 'resize' | 'scroll'
/** Why the scheduler asks a feature to re-place what it pinned. */
export type RepositionReason = ViewportReason | 'composer'

/**
 * A feature's handle on the shared `ui` registry. Every hook is optional: the
 * scheduler calls the ones a feature implements and skips the rest (D76).
 */
export interface FeatureHandle {
  /** Every scheduler pass, in FEATURES order. */
  sync?(): void
  /**
   * The pass's read phase, before every feature's `sync` of the same frame
   * (D40): a feature that places boxes reads them here and writes them in
   * `sync`, so no feature's write forces a layout under another's read.
   */
  measure?(): void
  /**
   * Whether a batch confined to the conversation column cannot change what this
   * feature reads: such a batch skips its pass (D40). Leave it out when the
   * answer is not certain — the pass then runs as it always did.
   */
  skipOnContentOnly?: boolean
  /** Whether the press landed inside the feature's own DOM; a press it does not own closes it through `close('outside')`. */
  owns?(target: Node): boolean
  /** Every press. */
  onPointerDown?(target: EventTarget | null): void
  close?(reason?: CloseReason): void
  /** A composer-input event. */
  onInput?(target: EventTarget | null): void
  /** Every focusin, after the composer route. */
  onFocusIn?(target: HTMLElement): void
  /**
   * Boxes may have moved: `'resize'` (the window changed size), `'scroll'`
   * (something scrolled; `scrolled` holds what did, and no size changed) or
   * `'composer'` (the composer card changed size). A popover anchored to a
   * trigger follows every reason; work that follows sizes skips `'scroll'`.
   */
  reposition?(reason: RepositionReason, scrolled: readonly EventTarget[]): void
  /**
   * The read phase of the frame a scroll or resize repositions in, before
   * every feature's `reposition` (D40): a feature that pins boxes reads them
   * here, so no feature's reposition forces a layout under another's.
   */
  measureReposition?(reason: ViewportReason): void
  /** The locale, the preferences or the model copy changed. */
  onCopyChange?(): void
  /** Every keydown, after the Esc route; a feature that takes the key calls `event.preventDefault()` itself. */
  onKey?(event: KeyboardEvent): void
  /** The reader moved the pointer, pressed it or pressed a key (the skin's own synthetic Esc aside). */
  onActivity?(): void
  /** The feature's own teardown, for a handle that also hands it to its install. */
  teardown?(): void
}

/** The two calls on the registry that are no feature's: the entry and the scheduler put them there. */
export interface SchedulerCalls {
  /** Ask for a pass on the next frame (installScheduler). */
  schedule?: () => void
  /** Switch one feature off for the rest of this generation. */
  retire: (name: string) => void
}

/** The registry the scheduler reads: each installed feature's handle under its handle name. */
export type SchedulerUi<Name extends string> = SchedulerCalls & { [K in Name]?: FeatureHandle }

/** Where a change comes from: it hears the listener, and answers the function that stops hearing. */
export type ChangeSource = (listener: () => void) => () => void

/** What the skin hands the scheduler: the sources it listens to and the two answers only the skin gives. */
export interface SchedulerSources {
  /** Changes that rebuild a feature's copy and ask for a pass: the preferences, the model copy. */
  copyChange: ChangeSource[]
  /** Changes that only ask for a pass: the account's name, the launcher's contract. */
  refresh: ChangeSource[]
  /**
   * Read the stored preferences. A form that is already served answers
   * synchronously, so it runs once the sources above are subscribed.
   */
  start(): void
  /** The system's reduced-motion flag flipped: the skin's own attribute follows it. */
  systemMotionChanged(): void
}

/**
 * The handle's hooks `dispatch` may call. The flag beside them
 * (`skipOnContentOnly`) is read by the pass itself.
 */
export type FeatureHook = 'sync' | 'measure' | 'owns' | 'onPointerDown' | 'close' | 'onInput' | 'onFocusIn' | 'reposition' | 'measureReposition' | 'onCopyChange' | 'onKey' | 'onActivity' | 'teardown'

/** Call one hook on whichever handle it is given, with the arguments that hook takes. */
export type Dispatch = <K extends FeatureHook>(hook: K, ...args: Parameters<NonNullable<FeatureHandle[K]>>) => void

/** Say once, loudly, that a feature was switched off: the console line is its only trace. */
export function reportFeatureFailure(name: string, error: unknown) {
  console.error(`[${skin().packageName}] "${name}" failed and was switched off:`, error)
}