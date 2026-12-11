/**
 * Host half of dsh-chat-smooth.
 *
 * Every motion this bundle carries is a browser effect over host DOM, so the
 * host half registers nothing: it exists to give the bundle a row in the
 * Loader and to keep the Client half's activation ordered by `dsh.client`.
 */
export function apply() {}
