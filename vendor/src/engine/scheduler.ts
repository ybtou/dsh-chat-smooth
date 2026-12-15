/**
 * The feature-handle types the ported upstream features use, kept as the
 * scheduler's public vocabulary. This plugin has no whole-page scheduler: the
 * handles are registered on the local `ui` by the installer and are shaped like
 * upstream's so the ported features compile and negotiate unchanged.
 */

export type CloseReason = 'outside' | 'escape' | 'composer'
export type ViewportReason = 'resize' | 'scroll'
export type RepositionReason = ViewportReason | 'composer'

/** One feature's optional hooks; the installer calls only the ones present. */
export interface FeatureHandle {
  sync?(): void
  measure?(): void
  skipOnContentOnly?: boolean
  owns?(target: Node): boolean
  onPointerDown?(target: EventTarget | null): void
  close?(reason?: CloseReason): void
  onInput?(target: EventTarget | null): void
  onFocusIn?(target: HTMLElement): void
  reposition?(reason: RepositionReason, scrolled: readonly EventTarget[]): void
  measureReposition?(reason: ViewportReason): void
  onCopyChange?(): void
  onKey?(event: KeyboardEvent): void
  onActivity?(): void
  teardown?(): void
}

export interface SchedulerCalls {
  schedule?: () => void
  retire: (name: string) => void
}
