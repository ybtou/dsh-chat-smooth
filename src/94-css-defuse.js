/**
 * Defuse host stylesheet rules that turn an ordinary class change into a
 * tree-wide style recalculation.
 *
 * Ported from dsh-perf-freeze 0.3.0 (MIT, baobao1994). Three DSH 0.3.0-rc.3 / rc.4
 * rules are rewritten in place through CSSOM and restored on teardown:
 *   - theme FontSettingsGroup: :nth-child(2) > :last-child -> :last-child > :last-child
 *   - settings-general GeneralSection: the :has(...) rule -> :not(*)
 *   - ds-harness-remote: .dshRemoteServiceAddress:has(form) > span -> :not(*)
 * Matching is by stylesheet data-path and selector shape, not hashed class names.
 */

const CSS_DEFUSE_OBSERVED = { childList: true, subtree: true }

function createCssDefuse() {
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return () => {}
  const changed = new Map()
  const apply = () => {
    const sheets = document.styleSheets
    if (!sheets || typeof sheets.length !== 'number') return
    for (const sheet of Array.from(sheets)) {
      let rules
      try { rules = sheet.cssRules } catch { continue }
      if (!rules) continue
      const owner = sheet.ownerNode
      const path = typeof owner?.getAttribute === 'function' ? owner.getAttribute('data-path') || '' : ''
      for (const rule of Array.from(rules)) {
        const selector = rule.selectorText
        if (typeof selector !== 'string') continue
        const compact = selector.replace(/\s+/g, '')
        let next = null
        if (path.endsWith('FontSettingsGroup.module.css') && compact.includes(':nth-child(2)>:last-child')) {
          next = selector.replace(/:nth-child\(2\)\s*>\s*:last-child/g, ':last-child > :last-child')
        } else if (path.endsWith('GeneralSection.module.css') && compact.includes(':has(~[data-slot-error],~[data-slot-item]>*)')) {
          next = ':not(*)'
        } else if (selector.includes('dshRemoteServiceAddress') && compact.includes(':has(form)') && compact.includes('>span')) {
          next = ':not(*)'
        }
        if (next === null || next === selector) continue
        try {
          if (!changed.has(rule)) changed.set(rule, selector)
          rule.selectorText = next
        } catch { /* a stylesheet that refuses the rewrite is skipped */ }
      }
    }
  }
  apply()
  const root = document.head || document.documentElement
  if (!root) return () => {}
  const observer = new MutationObserver(apply)
  observer.observe(root, CSS_DEFUSE_OBSERVED)
  return () => {
    observer.disconnect()
    for (const [rule, selector] of changed) {
      try { rule.selectorText = selector } catch {}
    }
    changed.clear()
  }
}
