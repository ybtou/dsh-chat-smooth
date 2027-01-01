/**
 * Antigravity-style composer skin, embedded from DawnFz/dsh-antigravity-theme (MIT).
 *
 * Only the composer is restyled: the input card's double-bezel shadow and radius,
 * the welcome-page tray that docks the composer to the bottom, the compact
 * attachment strip, the toolbar order (model left, permission right), and the
 * monochrome send / coral stop controls. Nothing outside the composer is
 * touched, and every rule is scoped under this bundle's body mark plus
 * `data-dsh-motion-ag-composer`, so turning the switch off restores the host's
 * own composer without a trace.
 *
 * Adapted to DSH themes: the Antigravity palette is not carried over, not even
 * as fallback values. Surfaces, borders, shadows, focus rings, button contrast,
 * disabled states and error red all come from the host's `--dsw-*` semantic
 * tokens, so light, dark and any host theme override are followed
 * automatically. Geometry, spacing, radii and toolbar order are the source
 * theme's.
 * Source: https://github.com/DawnFz/dsh-antigravity-theme (v1.0.10, d345550).
 */
const AG_COMPOSER_STYLE_ID = 'dsh-chat-smooth-ag-composer'
const AG_COMPOSER_ATTR = 'data-dsh-motion-ag-composer'
const AG_SCOPE = 'body[data-dsh-motion-smooth][' + AG_COMPOSER_ATTR + ']'

const AG_MODEL_OWNER = "[data-plugin='@deepseek-ai/dsh-client-ui-model-selection']"
const AG_MODEL_SEAT = "[data-slot='conversation.input.model']"
const AG_MODEL_BUTTON = AG_MODEL_SEAT + AG_MODEL_OWNER + " > div > button[aria-haspopup='menu']"
const AG_MODEL_MENU = '[data-document-portal]' + AG_MODEL_OWNER + ' > [data-model-menu]'
const AG_MODEL_CELL = AG_MODEL_MENU + " > button[role='menuitem']"
const AG_MODEL_ROW = AG_MODEL_MENU + ":not([class*='_settingsMenu']) > [class*='_groups'] button[role='menuitemradio']"
const AG_MAIN_COMPOSER_BAR = AG_SCOPE + " [data-conversation-content][data-conversation-variant='main'][data-content-phase='active'] [data-slot='conversation.composer.bar'][data-plugin='@deepseek-ai/dsh-client-ui-conversation']:not([data-conversation-variant='embedded'] *) > :has(> [data-composer-card] + [data-composer-dock])"

const AG_COMPOSER_CSS = `
/* ---------- composer surface tokens, mapped onto the DSH theme ---------- */
body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] {
  --ag-hairline: var(--dsw-alias-border-l2);
  --ag-composer-tray-bg: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 96%, var(--dsw-alias-label-primary));
  --ag-composer-tray-border: var(--dsw-alias-border-l2);
  --ag-composer-inner-border: var(--dsw-alias-border-l3);
  --ag-composer-halo: var(--ag-composer-tray-bg);
  --ag-focus-ring: var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  --ag-composer-shadow:
    0 0 0 1px var(--ag-composer-inner-border),
    0 0 0 4px var(--ag-composer-halo),
    0 0 0 5px var(--ag-composer-tray-border),
    var(--dsw-elevation-soft);
  --ag-composer-shadow-focus:
    0 0 0 1px var(--ag-focus-ring),
    0 0 0 4px var(--ag-composer-halo),
    0 0 0 5px color-mix(in srgb, var(--ag-focus-ring) 22%, transparent),
    var(--dsw-elevation-soft);
  --ag-composer-hero-shadow:
    0 0 0 1px var(--ag-composer-inner-border),
    var(--dsw-elevation-soft);
  --ag-composer-hero-shadow-focus:
    0 0 0 1px var(--ag-focus-ring),
    var(--dsw-elevation-soft);
  --ag-send-bg: var(--dsw-alias-button-contrast-fill, var(--dsw-alias-label-primary));
  --ag-send-hover: color-mix(in srgb, var(--dsw-alias-button-contrast-fill, var(--dsw-alias-label-primary)) 86%, var(--dsw-alias-label-primary-inverted));
  --ag-send-fg: var(--dsw-alias-label-primary-inverted);
  --ag-send-disabled-bg: var(--dsw-alias-interactive-bg-hover-solid, var(--dsw-alias-interactive-bg-hover));
  --ag-send-disabled-fg: var(--dsw-alias-label-caption);
  --ag-stop-bg: var(--dsw-alias-interactive-bg-hover-solid, var(--dsw-alias-interactive-bg-hover));
  --ag-stop-hover: var(--dsw-alias-interactive-bg-active, var(--dsw-alias-interactive-bg-hover));
  --ag-stop-fg: var(--dsw-alias-state-error-primary);
  --ag-stop-fg-hover: var(--dsw-alias-state-error-secondary);
  --ag-remove-bg: var(--dsw-alias-button-floating-fill, var(--dsw-alias-bg-layer-1));
  --ag-remove-hover-bg: var(--dsw-alias-button-floating-hover, var(--dsw-alias-interactive-bg-hover));
  --ag-remove-fg: var(--dsw-alias-label-secondary);
  --ag-remove-hover-fg: var(--dsw-alias-label-primary);
  --ag-remove-shadow: var(--dsw-elevation-soft);
  --ag-remove-hover-shadow: var(--dsw-elevation-prominent, var(--dsw-elevation-soft));
  --ag-code-border: var(--dsw-alias-border-l2);
  --ag-pill-bg: var(--dsw-alias-interactive-bg-hover);
  --ag-pill-hover: var(--dsw-alias-interactive-bg-active, var(--dsw-alias-interactive-bg-hover));
  --ag-send-arrow-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='none' stroke='black' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M8 12.0V4.3'/%3E%3Cpath d='M4.8 7.35Q6.4 5.5 8 4.1Q9.6 5.5 11.2 7.35'/%3E%3C/svg%3E");
  --ag-remove-x-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12' fill='none' stroke='black' stroke-width='1.3' stroke-linecap='round'%3E%3Cpath d='M3.6 3.6L8.4 8.4M8.4 3.6L3.6 8.4'/%3E%3C/svg%3E");
}
/* Dark themes: keep the tray a layer below the input card instead of mixing it lighter. */
body[data-dsh-motion-smooth][data-dsh-motion-ag-composer][data-ds-dark-theme] {
  --ag-composer-tray-bg: var(--dsw-alias-bg-layer-1, var(--dsw-alias-bg-base));
}
/* Bottom-docked Antigravity Hero layout: greeting centered vertically in the
   open canvas, four-sided nested composer tray resting near the bottom. */
body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-phase='hero'] [data-conversation-scroll],
body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-content-phase='hero'] [data-conversation-scroll] {
  justify-content: flex-start;
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-phase='hero'] [data-composer-seat],
body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-content-phase='hero'] [data-composer-seat] {
  flex: 1 1 auto;
  min-height: 100%;
  justify-content: flex-end;
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [class*='_composerHero'] {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  gap: 0;
  padding-bottom: 20px;
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [class*='_composerHero'] > [class*='_root']:has([class*='_headline']) {
  flex: 1 1 auto;
  height: auto;
  display: flex;
  align-items: center;
  justify-content: center;
  padding-bottom: 28px;
}

/* True 4-sided nested outer tray around the themed Hero input card:
   top block = _heroWorkspaceRow, bottom cradle = InputBar ._root._hero. */
body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [class*='_composerHero'] > [class*='_heroWorkspaceRow'] {
  box-sizing: border-box;
  width: calc(100% - 2 * var(--dsh-composer-side-clearance));
  max-width: var(--dsh-composer-card-max-width);
  margin: 0 auto 6px;
  padding: 6px 12px;
  border-radius: 14px;
  background: var(--ag-composer-tray-bg);
  border: 1px solid var(--ag-composer-tray-border);
  gap: 4px;
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [class*='_composerHero'] > [class*='_heroWorkspaceRow']:not(:has(+ [data-slot='conversation.input.dock'] > [data-slot-item] > *, + [data-slot='conversation.input.dock'] > [data-slot-error])) {
  margin-bottom: 0;
  padding: 4px 10px 3px;
  border-radius: 22px 22px 0 0;
  border-bottom: none;
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [class*='_composerHero'] > [class*='_heroWorkspaceRow']:not(:has(+ [data-slot='conversation.input.dock'] > [data-slot-item] > *, + [data-slot='conversation.input.dock'] > [data-slot-error])) ~ [data-slot='conversation.composer.bar'] [class*='_root'][class*='_hero'] {
  box-sizing: border-box;
  width: calc(100% - 2 * var(--dsh-composer-side-clearance));
  max-width: var(--dsh-composer-card-max-width);
  margin: 0 auto;
  padding: 2px 4px 4px;
  border-radius: 0 0 22px 22px;
  background: var(--ag-composer-tray-bg);
  border: 1px solid var(--ag-composer-tray-border);
  border-top: none;
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [class*='_composerHero'] > [class*='_heroWorkspaceRow'] button[class*='_workspace'] {
  min-height: 26px;
  padding: 0 7px;
  border-radius: 7px;
  font-size: 12.5px;
  font-weight: 500;
  color: var(--dsw-alias-label-secondary);
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [class*='_composerHero'] > [class*='_heroWorkspaceRow'] button[class*='_workspace'] [class*='_folder'] {
  color: var(--dsw-alias-label-tertiary);
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [class*='_composerHero'] > [class*='_heroWorkspaceRow'] button[class*='_workspace']:hover {
  color: var(--dsw-alias-label-primary);
}

/* Sleek compact Hero composer card height matching Antigravity (~82px card) */
body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [class*='_composerHero'] [data-composer-card] [data-composer-input] {
  min-height: 30px;
}

/* ── 5. Signature Antigravity Double-Bezel Composer & Toolbar Order ─────── */
body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] {
  position: relative;
  z-index: 1;
  flex: 0 1 auto;
  border-radius: 18px;
  padding-top: 6px;
  gap: 4px;
  background: var(--dsw-specific-input-major);
  transition: box-shadow 150ms ease;
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card]:not([class*='_cardWorkspaceTrigger']) {
  box-shadow: var(--ag-composer-shadow);
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card]:not([class*='_cardWorkspaceTrigger']):focus-within {
  box-shadow: var(--ag-composer-shadow-focus);
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [class*='_composerHero'] [data-composer-card]:not([class*='_cardWorkspaceTrigger']) {
  box-shadow: var(--ag-composer-hero-shadow);
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [class*='_composerHero'] [data-composer-card]:not([class*='_cardWorkspaceTrigger']):focus-within {
  box-shadow: var(--ag-composer-hero-shadow-focus);
}

/* The 5px outer ring extends 1px past the dock's 4px padding. Leave 2px visible on both sides. */
${AG_MAIN_COMPOSER_BAR} {
  padding-bottom: 2px;
}

${AG_MAIN_COMPOSER_BAR} > [data-composer-dock] {
  margin-top: 3px;
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] [data-composer-input] {
  min-height: 30px;
  padding: 4px 10px 0 15px;
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] [data-composer-placeholder] {
  inset: 4px 10px auto 15px;
  color: var(--dsw-alias-label-caption);
}

/* 0.4.1-alpha.2 adds a resize control inside .draft; keep text and placeholder clear of it. */
body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card][data-composer-expandable] [data-composer-input] {
  padding-inline-end: 32px;
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card][data-composer-expandable] [data-composer-placeholder] {
  inset-inline-end: 32px;
}

/* Compact Antigravity image attachment strip with subtle hairline separator & floating remove pill */
body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] [data-slot='conversation.input.attachments'] > [class*='_rail'] {
  margin: 0 calc(12px + var(--dsh-composer-attachment-clearance, 0px)) 2px 12px;
  padding: 0 0 7px;
  border-bottom: 1px solid var(--ag-hairline);
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] [data-slot='conversation.input.attachments'] [role='group'][class*='_rail'] {
  align-items: center;
  gap: 8px;
  padding: 7px 7px 1px 1px;
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] [data-slot='conversation.input.attachments'] [class*='_item']:has([class*='_imageItem']) {
  height: 36px;
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] [data-slot='conversation.input.attachments'] [class*='_imageItem'],
body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] [data-slot='conversation.input.attachments'] [class*='_thumbnail'] {
  width: 36px;
  height: 36px;
  border-radius: 8px;
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] [data-slot='conversation.input.attachments'] [class*='_thumbnail'] {
  border: 1px solid var(--ag-code-border);
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] [data-slot='conversation.input.attachments'] [class*='_imageItem'] button[class*='_remove'] {
  top: -5px;
  right: -5px;
  width: 16px;
  height: 16px;
  opacity: 1;
  border: none;
  background: var(--ag-remove-bg);
  color: var(--ag-remove-fg);
  box-shadow: var(--ag-remove-shadow);
  transition: background-color 110ms ease, color 110ms ease, box-shadow 110ms ease;
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] [data-slot='conversation.input.attachments'] [class*='_imageItem'] button[class*='_remove'] > svg {
  display: none;
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] [data-slot='conversation.input.attachments'] [class*='_imageItem'] button[class*='_remove']::before {
  content: '';
  display: block;
  width: 12px;
  height: 12px;
  background-color: currentColor;
  -webkit-mask: var(--ag-remove-x-mask) center / contain no-repeat;
  mask: var(--ag-remove-x-mask) center / contain no-repeat;
}

@media (hover: hover) {
  body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] [data-slot='conversation.input.attachments'] [class*='_imageItem'] button[class*='_remove']:hover {
    background: var(--ag-remove-hover-bg);
    color: var(--ag-remove-hover-fg);
    box-shadow: var(--ag-remove-hover-shadow);
  }
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] > [class*='_row'] {
  padding: 2px 10px 8px 10px;
  gap: 6px;
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] [class*='_tools'],
body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] [class*='_modes'],
body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] [class*='_trailing'],
body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] [class*='_standardControls'] {
  gap: 6px;
}

/* Antigravity toolbar order:
   LEFT:  [+] -> Model selector -> left plugins -> Plan
   RIGHT: right plugins -> Permission mode -> voice/activity -> Send / Stop */
body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] > [class*='_row']:not(:has([class*='_trailingActive'])) {
  justify-content: flex-start;
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] > [class*='_row']:not(:has([class*='_trailingActive'])) > [class*='_tools']:not([hidden]),
body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] > [class*='_row']:not(:has([class*='_trailingActive'])) > [class*='_tools']:not([hidden]) > [class*='_modes'],
body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] > [class*='_row']:not(:has([class*='_trailingActive'])) > [class*='_trailing'],
body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] > [class*='_row']:not(:has([class*='_trailingActive'])) > [class*='_trailing'] > [class*='_standardControls']:not([hidden]) {
  display: contents;
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] > [class*='_row'] [hidden] {
  display: none !important;
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] > [class*='_row']:not(:has([class*='_trailingActive']))::after {
  content: '';
  flex: 1 1 8px;
  order: 50;
  min-width: 8px;
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] > [class*='_row']:not(:has([class*='_trailingActive'])) button[class*='_add'] {
  order: 10;
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] > [class*='_row']:not(:has([class*='_trailingActive'])) ${AG_MODEL_SEAT}${AG_MODEL_OWNER} > :not([data-slot-item]),
body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] > [class*='_row']:not(:has([class*='_trailingActive'])) ${AG_MODEL_SEAT} > [data-slot-item]${AG_MODEL_OWNER} > * {
  order: 20;
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] > [class*='_row']:not(:has([class*='_trailingActive'])) [data-slot='conversation.input.left'] > :not([data-slot-item]),
body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] > [class*='_row']:not(:has([class*='_trailingActive'])) [data-slot='conversation.input.left'] > [data-slot-item] > * {
  order: 30;
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] > [class*='_row']:not(:has([class*='_trailingActive'])) [data-slot='conversation.input.plan'] > :not([data-slot-item]),
body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] > [class*='_row']:not(:has([class*='_trailingActive'])) [data-slot='conversation.input.plan'] > [data-slot-item] > * {
  order: 35;
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] > [class*='_row']:not(:has([class*='_trailingActive'])) [data-slot='conversation.input.right'] > :not([data-slot-item]),
body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] > [class*='_row']:not(:has([class*='_trailingActive'])) [data-slot='conversation.input.right'] > [data-slot-item] > * {
  order: 60;
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] > [class*='_row']:not(:has([class*='_trailingActive'])) [data-slot='conversation.input.permission'] > :not([data-slot-item]),
body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] > [class*='_row']:not(:has([class*='_trailingActive'])) [data-slot='conversation.input.permission'] > [data-slot-item] > * {
  order: 70;
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] > [class*='_row']:not(:has([class*='_trailingActive'])) [class*='_activity'] {
  order: 80;
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] > [class*='_row']:not(:has([class*='_trailingActive'])) button[class*='_primary'] {
  order: 90;
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] > [class*='_row']:not(:has([class*='_trailingActive'])) button[class*='_primary']:has(> svg > rect) {
  order: 95;
}

/* Ghost "+" button (matches Antigravity's clean borderless "+" in toolbar) */
body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] button[class*='_add'] {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  transition: background-color 120ms ease, color 120ms ease;
}

@media (hover: hover) {
  body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] button[class*='_add']:hover:not(:disabled) {
    background: var(--dsw-alias-interactive-bg-hover);
    color: var(--dsw-alias-label-primary);
  }
}

/* Keep right chevron room on native selects. The model seat is styled separately. */
body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] button[class*='_trigger']:not(${AG_MODEL_SEAT} button) {
  height: 28px;
  border-radius: 8px;
  padding-inline: 8px;
  font-size: 12.5px;
  font-weight: 500;
  color: var(--dsw-alias-label-secondary);
  transition: background-color 120ms ease, color 120ms ease;
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] select[class*='_select']:not(${AG_MODEL_SEAT} select) {
  height: 28px;
  border-radius: 8px;
  padding: 0 20px 0 8px;
  font-size: 12.5px;
  font-weight: 500;
  color: var(--dsw-alias-label-secondary);
  transition: background-color 120ms ease, color 120ms ease;
}

@media (hover: hover) {
  body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] button[class*='_trigger']:not(${AG_MODEL_SEAT} button):hover:not(:disabled),
  body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] select[class*='_select']:not(${AG_MODEL_SEAT} select):hover:not(:disabled) {
    background: var(--dsw-alias-interactive-bg-hover);
    color: var(--dsw-alias-label-primary);
  }
}

/* Permission trigger: flat ghost at rest, soft pill on hover/open */
body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] [data-slot='conversation.input.permission'] button[class*='_trigger'] {
  background: transparent;
  padding: 0 8px 0 9px;
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] [data-slot='conversation.input.permission'] button[class*='_trigger'][aria-expanded='true'] {
  background: var(--ag-pill-bg);
  color: var(--dsw-alias-label-primary);
}

@media (hover: hover) {
  body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] [data-slot='conversation.input.permission'] button[class*='_trigger']:hover:not(:disabled) {
    background: var(--ag-pill-hover);
  }
}

/* High-contrast monochrome Antigravity Send & Coral-Red Stop controls */
body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] button[class*='_primary'] {
  width: 30px;
  height: 30px;
  border-radius: 999px;
  corner-shape: round;
  background: var(--ag-send-bg);
  color: var(--ag-send-fg);
  box-shadow: var(--dsw-elevation-soft);
  transition: background-color 120ms ease, transform 100ms ease, opacity 120ms ease;
}

/* Compact soft-curved upward send arrow (leaves sending spinner, stop, and retry intact) */
body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] button[class*='_primary']:not([data-sending]):not(:has(> svg > rect)):not(:has(> svg > use)) > svg {
  display: none;
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] button[class*='_primary']:not([data-sending]):not(:has(> svg > rect)):not(:has(> svg > use))::before {
  content: '';
  display: block;
  width: 16px;
  height: 16px;
  background-color: currentColor;
  -webkit-mask: var(--ag-send-arrow-mask) center / 16px 16px no-repeat;
  mask: var(--ag-send-arrow-mask) center / 16px 16px no-repeat;
}

@media (hover: hover) {
  body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] button[class*='_primary']:hover:not(:disabled):not(:has(> svg > rect)) {
    background: var(--ag-send-hover);
  }
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] button[class*='_primary']:active:not(:disabled) {
  transform: scale(0.95);
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] button[class*='_primary']:disabled:not([data-sending]):not(:has(> svg > rect)) {
  opacity: 1;
  background: var(--ag-send-disabled-bg);
  color: var(--ag-send-disabled-fg);
  box-shadow: none;
}

/* Stop control during active runs: soft gray circle + pixel-snapped 10x10 coral-red square */
body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] button[class*='_primary']:has(> svg > rect) {
  background: var(--ag-stop-bg);
  color: var(--ag-stop-fg);
  box-shadow: none;
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] button[class*='_primary']:has(> svg > rect) > svg {
  display: none;
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] button[class*='_primary']:has(> svg > rect)::before {
  content: '';
  display: block;
  width: 10px;
  height: 10px;
  border-radius: 1.5px;
  background: var(--ag-stop-fg);
  box-sizing: border-box;
  flex: none;
}

@media (hover: hover) {
  body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] button[class*='_primary']:has(> svg > rect):hover:not(:disabled) {
    background: var(--ag-stop-hover);
  }
  body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] button[class*='_primary']:has(> svg > rect):hover:not(:disabled)::before {
    background: var(--ag-stop-fg-hover);
  }
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] [data-composer-card] button[class*='_primary']:has(> svg > rect):disabled {
  opacity: 0.45;
  cursor: default;
}
body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] ${AG_MODEL_BUTTON} {
  border-radius: 9px;
  padding-inline: 7px 5px;
  gap: 5px;
  font-size: 12.5px;
  font-weight: 500;
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] ${AG_MODEL_BUTTON}:not(:disabled)[aria-expanded='true'] {
  background: var(--ag-pill-bg);
  color: var(--dsw-alias-label-primary);
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] ${AG_MODEL_MENU} {
  padding: 6px;
}

/* Model-menu sizing stays with the host: its 240px settings width already fits
   the conversation column, while Antigravity's 300-420px expansion overflowed
   narrower panes to the left of the dialog. Only padding and row geometry are
   skinned here. */

/* Menu placement stays entirely with the host: rc.5 anchors the card with
   anchor(right)/anchor(top), while 0.4.0-alpha.1 uses position-area and
   position-try-fallbacks. Rewriting left/right here breaks the newer anchor
   placement and offsets the menu from its trigger. */


body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] ${AG_MODEL_CELL},
body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] ${AG_MODEL_ROW} {
  border-radius: 9px;
  padding-inline: 10px;
  min-height: 36px;
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] ${AG_MODEL_MENU} > [class*='_searchRow'] {
  margin: 1px 1px 5px;
  padding: 3px;
  border-radius: 9px;
  background: var(--ag-pill-bg);
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] ${AG_MODEL_ROW}[aria-checked='true']:not(:disabled) {
  background: var(--ag-pill-bg);
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] ${AG_MODEL_ROW}[aria-checked='true']:not(:disabled) > [class*='_check'] {
  color: var(--dsw-alias-state-business-primary);
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] ${AG_MODEL_ROW}:not(:disabled):is([data-highlighted], :focus-visible),
body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] ${AG_MODEL_CELL}:focus-visible {
  background: var(--ag-pill-hover);
}

body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] ${AG_MODEL_MENU} > [class*='_searchRow']:focus-within,
body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] ${AG_MODEL_ROW}:focus-visible,
body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] ${AG_MODEL_CELL}:focus-visible {
  box-shadow: inset 0 0 0 1px var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
}

@media (hover: hover) {
  body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] ${AG_MODEL_BUTTON}:hover:not(:disabled),
  body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] ${AG_MODEL_CELL}:hover:not(:disabled),
  body[data-dsh-motion-smooth][data-dsh-motion-ag-composer] ${AG_MODEL_ROW}:not([class*='_modelOption']):hover:not(:disabled) {
    background: var(--ag-pill-hover);
  }
}

/* Reduced motion: the composer's own transitions stand down. */
@media (prefers-reduced-motion: reduce) {
  ${AG_SCOPE} [data-composer-card],
  ${AG_SCOPE} [data-composer-card] button[class*='_add'],
  ${AG_SCOPE} [data-composer-card] button[class*='_trigger']:not(${AG_MODEL_SEAT} button),
  ${AG_SCOPE} [data-composer-card] select[class*='_select']:not(${AG_MODEL_SEAT} select),
  ${AG_SCOPE} [data-composer-card] button[class*='_primary'],
  ${AG_SCOPE} [data-composer-card] [data-slot='conversation.input.attachments'] [class*='_imageItem'] button[class*='_remove'] {
    transition: none;
  }
}
`

function createAntigravityComposer() {
  if (typeof document === 'undefined' || !document.head || !document.body) return () => {}
  const body = document.body
  body.setAttribute(AG_COMPOSER_ATTR, '')
  let style = document.getElementById(AG_COMPOSER_STYLE_ID)
  if (style === null) {
    style = document.createElement('style')
    style.id = AG_COMPOSER_STYLE_ID
    document.head.appendChild(style)
  }
  style.textContent = AG_COMPOSER_CSS
  return () => {
    if (style !== null) style.remove()
    body.removeAttribute(AG_COMPOSER_ATTR)
  }
}
