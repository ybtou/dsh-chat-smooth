/**
 * Whether the theme package that carries the same chat motion is on the page.
 * Its stamp and its sheets are its own, and both packages write the same rows:
 * while it is present this one keeps only the long-conversation layout, and the
 * rules of both stay apart because each is scoped by its own body stamp.
 */

const THEME_STAMP = 'data-dsh-claude-style'
const THEME_SHEET = 'style[data-plugin="dsh-claude-style"]'

/** Whether the theme package is stamped on the page or has a sheet mounted. */
export function peerThemePresent() {
  return document.body.hasAttribute(THEME_STAMP) || document.querySelector(THEME_SHEET) !== null
}
