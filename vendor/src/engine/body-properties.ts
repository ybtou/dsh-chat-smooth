/**
 * Write a custom property on the root element only when it changes. Upstream
 * routes this through its body-properties owner; this plugin has no ownership
 * sweep, so a direct write is enough for the ported page-zoom helper.
 */
export function writeBodyProperty(name: string, value: string | null) {
  const root = document.documentElement
  if (value === null) {
    if (root.style.getPropertyValue(name) !== '') root.style.removeProperty(name)
    return
  }
  if (root.style.getPropertyValue(name) !== value) root.style.setProperty(name, value)
}
