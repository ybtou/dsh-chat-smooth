/**
 * CSS offscreen rules ported from dsh-light-guard 0.10.1 (MIT, unifilitence).
 *
 * The host keeps every transcript row and tool step group in the DOM. These
 * two rules let the browser skip style, layout and paint for off-screen ones.
 * dsh-chat-smooth's measured row pins are inline and take precedence over the
 * fixed fallback sizes below; this sheet covers rows the long-chat helper does
 * not mark and tool step groups.
 */

const LIGHT_GUARD_CSS_ID = 'dsh-chat-smooth-light-guard-css'
const LIGHT_GUARD_CSS = [
  // Exclude anything already covered by the measured long-chat helper, including nested rows.
  'body[data-dsh-motion-smooth] [data-chat-turn]:not([hidden]):not([hidden] *):not([data-dsh-motion-row]):not([data-dsh-motion-row] [data-chat-turn]) { content-visibility: auto; contain-intrinsic-size: auto 120px; }',
  'body[data-dsh-motion-smooth] [data-step-process]:not([hidden]):not([hidden] *):not([data-dsh-motion-row]):not([data-dsh-motion-row] [data-step-process]) { content-visibility: auto; contain-intrinsic-size: auto 48px; }',
].join('\n')

function createLightGuardCss() {
  if (typeof document === 'undefined' || !document.head) return () => {}
  let style = document.getElementById(LIGHT_GUARD_CSS_ID)
  if (style === null) {
    style = document.createElement('style')
    style.id = LIGHT_GUARD_CSS_ID
    document.head.appendChild(style)
  }
  style.textContent = LIGHT_GUARD_CSS
  return () => {
    const existing = document.getElementById(LIGHT_GUARD_CSS_ID)
    if (existing !== null) existing.remove()
  }
}
