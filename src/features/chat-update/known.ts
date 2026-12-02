/**
 * The newest published version the timed check has seen.
 *
 * The check runs off the page, with no card of its own to put its answer in; the
 * version it found is kept here so this package's detail section can name the
 * latest version while its own ask is still out, or after that ask failed.
 */

let known: string | null = null

/** Record the version the timed check found. */
export function noteKnownVersion(version: string): void {
  known = version
}

/** The version the timed check last found, or null where it found none. */
export function knownVersion(): string | null {
  return known
}

/** Forget the recorded version, so a torn-down feature leaves nothing behind. */
export function forgetKnownVersion(): void {
  known = null
}
