/**
 * Sidebar hover-preview guard, ported from liyolin/dsh-we-scroll-guard
 * (v0.2.0, MIT). DSH's HoverCard preview opens from React's
 * onPointerEnter (synthesised from pointerover) on sidebar rows and then
 * measures geometry while the card is visible. Suppressing pointerover at the
 * document capture phase for rows inside the sidebar keeps the React preview
 * from opening, while click, focus, keyboard preview and CSS :hover remain.
 *
 * Only runs while the preference is on; the listener is removed on teardown.
 */
const HOVER_GUARD_ROW = '[data-row-key]'
const HOVER_GUARD_SIDEBAR = '[data-slot="sidebar"], [data-sidebar], [class*="_sidebarCol"]'
const HOVER_GUARD_EDITABLE = 'input, textarea, select, [contenteditable], [contenteditable="true"]'
const HOVER_GUARD_HANDLE = '__DSH_CHAT_SMOOTH_HOVER_GUARD__'

function createHoverPreviewGuard() {
  if (typeof document === 'undefined' || typeof document.addEventListener !== 'function') return () => {}
  let blocked = 0

  const inSidebarRow = (target) => {
    if (!(target instanceof Element)) return false
    const row = target.closest(HOVER_GUARD_ROW)
    if (row === null) return false
    if (row.closest(HOVER_GUARD_SIDEBAR) === null) return false
    if (target.closest(HOVER_GUARD_EDITABLE) !== null) return false
    return true
  }

  const onPointerOver = (event) => {
    if (event.pointerType === 'touch') return
    if (!inSidebarRow(event.target)) return
    blocked += 1
    event.stopPropagation()
    if (typeof event.stopImmediatePropagation === 'function') event.stopImmediatePropagation()
  }

  document.addEventListener('pointerover', onPointerOver, { capture: true, passive: true })
  const api = { blocked: () => blocked }
  globalThis[HOVER_GUARD_HANDLE] = api

  return () => {
    document.removeEventListener('pointerover', onPointerOver, { capture: true })
    if (globalThis[HOVER_GUARD_HANDLE] === api) delete globalThis[HOVER_GUARD_HANDLE]
  }
}
