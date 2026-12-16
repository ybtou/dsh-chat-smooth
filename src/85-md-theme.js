/**
 * The markdown theme: a fence's frame and chip, and a table's frame.
 *
 * Ported from upstream's `theme/typography.css` — only the two parts a reader sees
 * in this plugin's scope: the code block and its inline chip, and the table frame.
 * The values are upstream's, with the host's own tokens preferred wherever it
 * publishes one, so the two skins agree instead of one overriding the other.
 *
 * What is deliberately not here: the fence's *fill*. Upstream leaves it to the host's
 * `--dsw-alias-markdown-code-block` token because the host pins `pre.shiki` with
 * `!important`, and a `background` written here would never apply. The same is true
 * for this plugin: the frame is what can be drawn.
 */

const MD_THEME_STYLE_ID = 'dsh-motion-md-theme'
/** Set on a chat table that has a thead. Replaces the table:has(thead) selector. */
const MD_TABLE_HEAD_ATTR = 'data-dsh-motion-has-thead'

/**
 * The tokens the two parts below read.
 *
 * Upstream derives them from its own palette (canvas ± a lightness step). This bundle
 * carries no palette, so each is mixed from what the host already publishes, with a
 * fixed fallback for the one value upstream also hard-codes. `color-mix` is what
 * keeps a dark theme readable without a second set of literals.
 */
const MD_THEME = `
body[${BODY_ATTR}] {
  --dsh-claude-font-code: var(--ds-font-family-code, 'JetBrains Mono', ui-monospace, 'SF Mono', 'Fira Code', Consolas, 'Liberation Mono', Menlo, Courier, monospace);
  --dsh-claude-inline-code-bg: color-mix(in srgb, var(--dsw-alias-label-primary, #1a1a1a) 5%, transparent);
  --dsh-claude-inline-code-fg: var(--dsw-alias-label-secondary, inherit);
  --dsh-claude-table-head: color-mix(in srgb, var(--dsw-alias-label-primary, #1a1a1a) 4%, transparent);
}
body[${BODY_ATTR}][${DOM.DARK}] {
  --dsh-claude-table-head: color-mix(in srgb, #fff 7%, transparent);
}
/* The frame lives on the wrapper, so the banner and the code share one rounded
   outline. The fill is the host's, and stays the host's.
   overflow: clip is what makes the corner read as a corner: the banner's own fill
   and the code's background are rectangles, and a rounded border alone leaves their
   square corners showing outside it. Clip rather than hidden — hidden would make
   this a scroll container and take the fence's horizontal scrolling away from the
   host's own. */
body[${BODY_ATTR}] .md-code-block {
  border: 1px solid var(--dsw-alias-border-l1, rgba(128, 128, 128, 0.28));
  border-radius: 16px;
  overflow: clip;
  margin: 12px 0;
}
/* Upstream's rhythm against the host's 16px/19px, and its weight: 500 keeps a
   monospaced run from reading heavier than the prose beside it. */
body[${BODY_ATTR}] .md-code-block pre,
body[${BODY_ATTR}] .md-code-block pre code {
  line-height: calc(23px + var(--dsh-content-font-delta, 0px)) !important;
  font-weight: 500 !important;
}
body[${BODY_ATTR}] pre {
  font-family: var(--dsh-claude-font-code);
  font-size: calc(1em - 1px) !important;
  font-weight: 500 !important;
}
body[${BODY_ATTR}] pre code {
  font-size: inherit !important;
  font-weight: 500 !important;
}
/* The inline chip: the host makes it an inline-flex box inheriting the prose line
   box, which leaves empty wash above and below the glyphs. line-height 1.2 collapses
   it onto them; lower values start clipping descenders. */
body[${BODY_ATTR}] code:not(pre code) {
  font-family: var(--dsh-claude-font-code);
  background: var(--dsh-claude-inline-code-bg);
  color: var(--dsh-claude-inline-code-fg);
  border: 1px solid var(--dsw-alias-border-l1, rgba(128, 128, 128, 0.28));
  border-radius: 4px;
  padding: 1px;
  font-size: calc(1em - 1px) !important;
  line-height: 1.2;
}
/* The table frame: the host's half-pixel row separator, rounded like the code block.
   border-box keeps the border inside the 100% width — a content-box frame stands a
   border wider than the row, and the right edge gets cropped. */
body[${BODY_ATTR}]:not([${RENDER_PERF_ATTR}]) ${DOM.CHAT_FLOW} table {
  border-spacing: 0 !important;
  border-collapse: collapse !important;
  width: max-content !important;
  min-width: 100% !important;
  max-width: max-content !important;
  margin: 12px 0 !important;
}
/* The table frame: the host's half-pixel row separator, rounded like the code block.
   border-box keeps the border inside the 100% width — a content-box frame stands a
   border wider than the row, and the right edge gets cropped.
   overflow: clip is what makes the corner read: the head row's own fill is a
   rectangle and shows its square corner outside a rounded border otherwise. Clip
   rather than hidden, for the same reason as the fence — a wide table still scrolls
   in the host's own wrapper, and hidden would make this the scroll container. */
body[${BODY_ATTR}][${RENDER_PERF_ATTR}] ${DOM.CHAT_FLOW} table[${MD_TABLE_HEAD_ATTR}] {
  border: 0.5px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.2));
  border-radius: 16px;
  overflow: clip;
  background-clip: padding-box;
  width: 100% !important;
  max-width: var(--dsh-chat-content-width, 100%) !important;
}
body[${BODY_ATTR}]:not([${RENDER_PERF_ATTR}]) ${DOM.CHAT_FLOW} table:has(thead) {
  border: 0.5px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.2));
  border-radius: 16px;
  overflow: clip;
  background-clip: padding-box;
  width: 100% !important;
  max-width: var(--dsh-chat-content-width, 100%) !important;
}
/* Every first and last cell, whatever element the renderer used. */
body[${BODY_ATTR}] ${DOM.CHAT_FLOW} tr > :first-child {
  padding-left: 16px !important;
}
body[${BODY_ATTR}] ${DOM.CHAT_FLOW} tr > :last-child {
  padding-right: 16px !important;
}
body[${BODY_ATTR}] ${DOM.CHAT_FLOW} thead th,
body[${BODY_ATTR}] ${DOM.CHAT_FLOW} thead td {
  background: var(--dsh-claude-table-head, #f0f0ef) !important;
}
`

/**
 * Mark a table with thead instead of asking CSS to evaluate :has(thead).
 *
 * :has() is paid for in invalidation scope: every child inserted under its
 * subject re-runs the match. Here the subject is only a table, but moving the
 * fact to a class-like attribute removes that work entirely, the same idea as
 * dsh-plugin-polish's parentState engine (which rewrites :has rules on the
 * scroll container, where the invalidation scope is thousands of nodes).
 */
function markMarkdownTables() {
  let tables = []
  try { tables = Array.from(document.querySelectorAll(DOM.CHAT_FLOW + ' table')) } catch { return }
  for (const table of tables) {
    let hasHead = false
    try { hasHead = table.tHead !== undefined ? table.tHead !== null : table.querySelector('thead') !== null } catch { hasHead = false }
    if (hasHead) table.setAttribute(MD_TABLE_HEAD_ATTR, '')
    else table.removeAttribute(MD_TABLE_HEAD_ATTR)
  }
}

function markdownMutationRelevant(records) {
  for (const record of records) {
    for (const node of record.addedNodes) {
      if (node === null || node === undefined || node.nodeType !== 1) continue
      try {
        if (node.tagName === 'TABLE' || node.tagName === 'THEAD' || node.tagName === 'TBODY') return true
        if (typeof node.querySelector === 'function' && node.querySelector('table, thead, tbody') !== null) return true
        if (typeof node.closest === 'function' && node.closest('table') !== null) return true
      } catch { /* ignore */ }
    }
  }
  return false
}

/** Mount the markdown theme; the plugin's teardown takes it off again. */
function mountMarkdownTheme() {
  const existing = document.getElementById(MD_THEME_STYLE_ID)
  if (existing !== null) return () => {}
  const style = document.createElement('style')
  style.id = MD_THEME_STYLE_ID
  style.textContent = MD_THEME
  document.head.appendChild(style)
  markMarkdownTables()
  let stopWatch = null
  if (typeof subscribeMutations === 'function') {
    stopWatch = subscribeMutations(document.body, { childList: true, subtree: true }, (records) => {
      if (markdownMutationRelevant(records)) markMarkdownTables()
    })
  }
  return () => {
    if (stopWatch !== null) stopWatch()
    for (const table of document.querySelectorAll('[' + MD_TABLE_HEAD_ATTR + ']')) table.removeAttribute(MD_TABLE_HEAD_ATTR)
    style.remove()
  }
}
