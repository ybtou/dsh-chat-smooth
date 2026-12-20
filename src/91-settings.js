/**
 * The plugin's own page in DSH Settings.
 *
 * Every switch writes through the same preference store the motions already
 * read, so the page is a view over one answer, never a second source.
 */

/** Namespace used only for the optional host locale binding. */
const SETTINGS_NS = 'dsh-chat-smooth'

/** Baseline copy; the locale service, when present, supplies the label. */
const SETTINGS_TEXT = {
  zh: {
    nav: '对话动效',
    title: '对话动效',
    intro: '这些开关直接作用于本插件。改动后点「保存设置」写入本浏览器，然后请自己刷新界面使其生效。',
    save: '保存设置',
    saved: '已保存，请刷新界面使改动生效。',
    unsaved: '有未保存的改动，点「保存设置」写入。',
    reset: '恢复默认',
    messageEnter: '消息飞入',
    grow: '原地生长',
    smoothFollow: '流式平滑跟随',
    charFade: '逐字符淡入',
    statusSweep: '等待行与扫光',
    caretFollow: '跟随光标',
    rowFade: '行淡入淡出',
    longChatRender: '长对话省渲染',
    longChatEffective: '按实测行高让离屏内容跳过布局与绘制。',
    longChatBlocked: '测试性优化「长对话渲染性能」已关闭，本开关当前不生效。',
    sessionListGate: '会话列表节流',
    sessionGateEffective: '投影值变化最多攒一秒发布；可见字段变化立即发布。',
    sessionGateBlocked: '测试性优化「性能助手迁移」已关闭，本开关当前不生效。',
    reducedMotion: '减少动态效果',
    testPerfBoost: '性能助手迁移（9416233）',
    testRenderPerf: '长对话渲染性能（aa84736）',
    reset: '恢复默认',
    version: '版本',
    active: '当前助手',
    chatGroup: '动效',
    fontGroup: '字体',
    claudeFont: '全局 Claude 字体',
    claudeFontNote: '界面用 Claude 无衬线、对话正文用衬线、代码用等宽；内置 OFL 近似字体，检测到自备 Anthropic 字体时自动启用。',
    appearanceGroup: '外观',
    antigravityComposer: 'Antigravity 输入框',
    antigravityComposerNote: '按 DawnFz/dsh-antigravity-theme 重画底栏输入框：双层描边卡片、欢迎页四边嵌套托盘、紧凑附件条、模型置左权限置右，以及黑白发送键与珊瑚红停止键。',
    rippleBackground: '水波纹字符背景',
    rippleBackgroundNote: '在新会话页与对话页背景铺一层会荡开水波的数字与字母：点击页面从落点荡开波纹，波前为链接蓝、波后为次级文字色；颜色跟随 DSH 主题，减少动态效果时静止显示。',
    hoverPreviewGuard: '侧栏悬停预览拦截',
    hoverPreviewGuardNote: '鼠标扫过侧栏会话／工作区行时不弹出 HoverCard 详情预览，避免 React 反复测量几何触发重排；点击、键盘聚焦与输入框不受影响，关闭后恢复预览。',
    perfGroup: '性能与无障碍',
    testGroup: '测试性优化',
    testIntro: '下面几项是实验性优化，便于单独 A/B 和回退：前两项对应最近两次性能提交，后两项移植自社区性能插件并已按 0.3.0-rc.3 / rc.4 适配。关闭时对应的优化不会启动。',
    testLazyMedia: '媒体按需加载',
    testLazyMediaNote: '聊天图片懒加载与异步解码，视频仅预取元数据，切到后台时暂停视频。',
    testBackgroundSleep: '后台休眠',
    testBackgroundSleepNote: '页面隐藏时暂停动画与过渡；隐藏 45 秒后停用长对话观察器并清空资源计时。',
    cssDefuse: '宿主样式失效修补',
    cssDefuseNote: '改写宿主会放大样式重算的 CSS 规则；设置页最后一项可能多一条细底边。',
    lightGuardCss: '离屏渲染（轻量护航）',
    lightGuardCssNote: '给离屏的对话轮次与工具步骤组加 content-visibility。',
    streamTrim: '流窗口裁剪',
    streamTrimNote: '首次最多加载 100 条；超大的工具 schema 与输出仅在前端折叠显示，不改原始日志与模型上下文。',
    maintenanceGroup: '性能维护',
    maintenanceIntro: '体检与冷归档在宿主执行，按需读取；归档只移动目录，不删除数据。首次使用前请先重启 DSH 让宿主路由生效。',
    scan: '立即体检',
    scanning: '体检中…',
    archivePreview: '预览可归档会话',
    archiveList: '查看已归档',
    archiving: '归档中…',
    restoring: '还原中…',
    refresh: '刷新',
    selectAll: '全选',
    clearAll: '取消全选',
    archiveRun: '归档所选',
    restoreRun: '还原所选',
    maintenanceEmpty: '点击上方按钮开始。',
    maintenanceNoItems: '没有符合条件的会话。',
    scanSummary: '体检完成',
    archiveDone: '归档完成',
    restoreDone: '还原完成',
    longChatRender: '长对话省渲染',
    longChatEffective: '按实测行高让离屏内容跳过布局与绘制。',
    longChatBlocked: '测试性优化「长对话渲染性能」已关闭，本开关当前不生效。',
    sessionListGate: '会话列表节流',
    sessionGateEffective: '投影值变化最多攒一秒发布；可见字段变化立即发布。',
    sessionGateBlocked: '测试性优化「性能助手迁移」已关闭，本开关当前不生效。',
    reducedMotion: '减少动态效果',
    messageEnter: '消息飞入',
    smoothFollow: '流式平滑跟随',
    charFade: '逐字符淡入',
    statusSweep: '等待行与扫光',
    caretFollow: '跟随光标',
    rowFade: '行淡入淡出',
    grow: '原地生长',
    testPerfBoost: '性能助手迁移（9416233）',
    testRenderPerf: '长对话渲染性能（aa84736）',
    reset: '恢复默认',
    version: '版本',
    active: '当前助手',
  },
  en: {
    nav: 'Chat motion',
    title: 'Chat motion',
    intro: 'These switches apply to this plugin directly. After changing them, click Save settings to write them to this browser, then reload the interface yourself for them to take effect.',
    save: 'Save settings',
    saved: 'Saved. Please reload the interface for the changes to take effect.',
    unsaved: 'You have unsaved changes. Click Save settings to write them.',
    reset: 'Reset to defaults',
    messageEnter: 'Message flight',
    grow: 'Grow in place',
    smoothFollow: 'Smooth streaming follow',
    charFade: 'Character fade-in',
    statusSweep: 'Waiting row and sweep',
    caretFollow: 'Following caret',
    rowFade: 'Row fades',
    longChatRender: 'Long-chat render saving',
    longChatEffective: 'Off-screen content skips layout and paint using measured row heights.',
    longChatBlocked: 'The experimental long-chat render optimization is off, so this switch has no effect.',
    sessionListGate: 'Session-list throttling',
    sessionGateEffective: 'Projection-only changes flush at most once a second; visible fields publish at once.',
    sessionGateBlocked: 'The experimental performance-helper migration is off, so this switch has no effect.',
    reducedMotion: 'Reduce motion',
    testPerfBoost: 'Performance helpers (9416233)',
    testRenderPerf: 'Long-chat rendering (aa84736)',
    reset: 'Reset to defaults',
    version: 'Version',
    active: 'Active helpers',
    chatGroup: 'Motion',
    fontGroup: 'Typography',
    claudeFont: 'Global Claude typeface',
    claudeFontNote: 'Claude sans for the interface, serif for conversation prose and mono for code. OFL look-alikes ship with the bundle; optional Anthropic faces load when present in your drop point.',
    appearanceGroup: 'Appearance',
    antigravityComposer: 'Antigravity composer',
    antigravityComposerNote: 'Restyles the bottom composer after DawnFz/dsh-antigravity-theme: double-bezel card, four-sided welcome tray, compact attachment strip, model on the left and permission on the right, monochrome send and coral stop controls.',
    rippleBackground: 'Ripple glyph background',
    rippleBackgroundNote: 'A field of digits and letters behind the hero and conversation pages; a press sends waves out from it, blue at the front and secondary ink behind. Colours follow the DSH theme; reduced motion keeps the field still.',
    hoverPreviewGuard: 'Sidebar hover-preview guard',
    hoverPreviewGuardNote: 'Keeps HoverCard previews closed on sidebar session/workspace rows so repeated geometry reads do not trigger reflow; clicks, keyboard focus and text fields still work, and turning it off restores previews.',
    perfGroup: 'Performance and accessibility',
    testGroup: 'Experimental optimizations',
    testIntro: 'The switches below are experimental optimizations, easy to A/B test or roll back: the first two map to the latest two performance commits, the last two are ported from community performance plugins and adapted to 0.3.0-rc.3 / rc.4. Turning one off stops its optimization.',
    testLazyMedia: 'Media on demand',
    testLazyMediaNote: 'Lazy-load and async-decode chat images, fetch only video metadata, and pause video while the page is hidden.',
    testBackgroundSleep: 'Background sleep',
    testBackgroundSleepNote: 'Pause animations and transitions while hidden; after 45 s park the long-chat observer and clear resource timing.',
    cssDefuse: 'Host style-invalidation fix',
    cssDefuseNote: 'Rewrites three host CSS rules that amplify a class change into a tree-wide restyle; the last settings row may gain a hairline border.',
    lightGuardCss: 'Offscreen rendering (light guard)',
    lightGuardCssNote: 'Adds content-visibility to off-screen chat turns and tool step groups.',
    streamTrim: 'Stream window trimming',
    streamTrimNote: 'Loads at most 100 messages at first; oversized tool schemas and outputs are elided in the front end only, leaving logs and model context untouched.',
    maintenanceGroup: 'Performance maintenance',
    maintenanceIntro: 'Health checks and cold archiving run on the host on demand. Archiving only moves directories and never deletes data. Restart DSH once so the host routes are registered.',
    scan: 'Run health check',
    scanning: 'Checking…',
    archivePreview: 'Preview archivable sessions',
    archiveList: 'View archived',
    archiving: 'Archiving…',
    restoring: 'Restoring…',
    refresh: 'Refresh',
    selectAll: 'Select all',
    clearAll: 'Clear selection',
    archiveRun: 'Archive selected',
    restoreRun: 'Restore selected',
    maintenanceEmpty: 'Use the buttons above to start.',
    maintenanceNoItems: 'No matching sessions.',
    scanSummary: 'Health check complete',
    archiveDone: 'Archive complete',
    restoreDone: 'Restore complete',
    longChatRender: 'Long-chat render saving',
    longChatEffective: 'Off-screen content skips layout and paint using measured row heights.',
    longChatBlocked: 'The experimental long-chat render optimization is off, so this switch has no effect.',
    sessionListGate: 'Session-list throttling',
    sessionGateEffective: 'Projection-only changes flush at most once a second; visible fields publish at once.',
    sessionGateBlocked: 'The experimental performance-helper migration is off, so this switch has no effect.',
    reducedMotion: 'Reduce motion',
    messageEnter: 'Message flight',
    smoothFollow: 'Smooth streaming follow',
    charFade: 'Character fade-in',
    statusSweep: 'Waiting row and sweep',
    caretFollow: 'Following caret',
    rowFade: 'Row fades',
    grow: 'Grow in place',
    testPerfBoost: 'Performance helpers (9416233)',
    testRenderPerf: 'Long-chat rendering (aa84736)',
    reset: 'Reset to defaults',
    version: 'Version',
    active: 'Active helpers',
  },
}

/** Theme-token-only styling; the renderer mounts these rules in the main document. */
const SETTINGS_STYLE_ID = 'dsh-chat-smooth-settings-style'
const SETTINGS_STYLE = `
.dsh-motion-settings {
  display: flex;
  flex-direction: column;
  gap: 24px;
  max-width: 720px;
  color: var(--dsw-alias-label-primary);
}
.dsh-motion-settings h2 {
  margin: 0;
  font-size: 16px;
  line-height: 24px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary);
}
.dsh-motion-settings h3 {
  margin: 0;
  font-size: 14px;
  line-height: 22px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary);
}
.dsh-motion-settings-card {
  border: 0.5px solid var(--dsw-alias-settings-card-stroke);
  background: var(--dsw-alias-settings-card-fill);
  border-radius: var(--dsw-radius-xl);
  padding: 4px 14px;
}
.dsh-motion-settings-experiment-card {
  background: var(--dsw-alias-bg-module-platform);
}
.dsh-motion-settings-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 0;
}
.dsh-motion-settings-row + .dsh-motion-settings-row {
  border-top: 0.5px solid var(--dsw-alias-border-l3);
}
.dsh-motion-settings-label {
  display: block;
  font-size: 14px;
  line-height: 22px;
  color: var(--dsw-alias-label-primary);
}
.dsh-motion-settings-note {
  margin-top: 2px;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-tertiary);
}
.dsh-motion-settings-experiment {
  color: var(--dsw-alias-state-warn-label);
}
.dsh-motion-settings-saved {
  color: var(--dsw-alias-state-success-primary);
}
.dsh-motion-settings-unsaved {
  color: var(--dsw-alias-state-warn-label);
}
.dsh-motion-settings-switch {
  box-sizing: border-box;
  position: relative;
  flex: none;
  appearance: none;
  -webkit-appearance: none;
  width: 40px;
  height: 24px;
  margin: 3px 0;
  padding: 0;
  border: 0.5px solid var(--dsw-alias-border-l3);
  border-radius: 999px;
  background: var(--dsw-alias-bg-module-platform);
  cursor: pointer;
  transition: background-color 180ms ease, border-color 180ms ease;
}
.dsh-motion-settings-switch[aria-checked="true"] {
  background: var(--dsw-alias-state-success-primary);
}
.dsh-motion-settings-switch::after {
  content: '';
  position: absolute;
  top: 2px;
  left: 2px;
  display: block;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--dsw-alias-label-primary);
  transition: transform 180ms cubic-bezier(0.2, 0.8, 0.2, 1), background-color 180ms ease;
}
.dsh-motion-settings-switch[aria-checked="true"]::after {
  transform: translateX(16px);
}
.dsh-motion-settings-switch:focus-visible {
  outline: 2px solid var(--dsw-alias-border-focus);
  outline-offset: 2px;
}
.dsh-motion-settings-select,
.dsh-motion-settings-button {
  box-sizing: border-box;
  padding: 6px 10px;
  border: 0.5px solid var(--dsw-alias-border-l3);
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-bg-module-platform);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 14px;
  line-height: 22px;
  cursor: pointer;
}
.dsh-motion-settings-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-tertiary);
}
.dsh-motion-maint-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 10px 0;
}
.dsh-motion-maint-actions .dsh-motion-settings-button[disabled] {
  opacity: 0.55;
  cursor: default;
}
.dsh-motion-maint-status {
  margin: 0 0 8px;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}
.dsh-motion-maint-section {
  padding: 8px 0 12px;
  border-top: 0.5px solid var(--dsw-alias-border-l3);
  font-size: 13px;
  line-height: 20px;
}
.dsh-motion-maint-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 260px;
  margin-top: 8px;
  overflow-y: auto;
}
.dsh-motion-maint-item {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 6px 8px;
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-bg-module-platform);
  cursor: pointer;
}
.dsh-motion-maint-item input {
  margin-top: 3px;
  flex: none;
}
.dsh-motion-maint-meta {
  min-width: 0;
  font-size: 11px;
  line-height: 16px;
  color: var(--dsw-alias-label-tertiary);
  overflow-wrap: anywhere;
}
.dsh-motion-maint-warning {
  margin: 4px 0 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-state-warn-label);
}
`

/** Pick a dictionary for the active host language without importing a Harness Client package. */
function settingsText() {
  try {
    const active = (typeof document !== 'undefined' ? document.documentElement?.lang : '') ?? (typeof navigator !== 'undefined' ? navigator.language : '') ?? ''
    if (String(active).toLowerCase().startsWith('en')) return SETTINGS_TEXT.en
  } catch { /* no document language: the Chinese copy is the key-set source. */ }
  return SETTINGS_TEXT.zh
}

/** Mount the section's own theme-token rules once. */
function mountSettingsStyles() {
  if (document.getElementById(SETTINGS_STYLE_ID) !== null) return () => {}
  const style = document.createElement('style')
  style.id = SETTINGS_STYLE_ID
  style.textContent = SETTINGS_STYLE
  document.head.appendChild(style)
  return () => style.remove()
}

/** One preference row, with a native checkbox carrying the switch role and state. */
function settingsRow(key, label, checked, onChange, note, extraClass) {
  return h('label', { key, className: 'dsh-motion-settings-row' + (extraClass === undefined ? '' : ' ' + extraClass) },
    h('span', null,
      h('span', { className: 'dsh-motion-settings-label' }, label),
      note === undefined ? null : h('span', { className: 'dsh-motion-settings-note' }, note),
    ),
    h('input', {
      type: 'checkbox',
      role: 'switch',
      'aria-checked': checked,
      checked,
      className: 'dsh-motion-settings-switch',
      onChange: (event) => onChange(key, event.target.checked),
    }),
  )
}

/** The plugin's own page in DSH Settings. */
function SettingsSection() {
  // The saved values live in readPrefs(); edits stay in a draft until Save is
  // pressed, so toggling a switch never changes the live page until the reader
  // commits and reloads. Saving writes the whole draft through writePrefs().
  const [draft, setDraft] = React.useState(() => ({ ...readPrefs() }))
  const [status, setStatus] = React.useState('')
  React.useEffect(() => mountSettingsStyles(), [])

  const text = settingsText()
  const saved = readPrefs()
  const dirty = Object.keys(draft).some((key) => draft[key] !== saved[key])
  const change = (key, value) => {
    setDraft((current) => ({ ...current, [key]: value }))
    setStatus('')
  }
  const boolRow = (key, label, note, extraClass) => settingsRow(key, label, draft[key] === true, change, note, extraClass)
  const save = () => {
    writePrefs(draft)
    setStatus('saved')
  }
  const reset = () => {
    setDraft({ ...DEFAULT_PREFS })
    setStatus('')
  }
  const statusClass = status === 'saved'
    ? 'dsh-motion-settings-note dsh-motion-settings-saved'
    : dirty ? 'dsh-motion-settings-note dsh-motion-settings-unsaved' : 'dsh-motion-settings-note'
  return h('div', { className: 'dsh-motion-settings' },
    h('h2', null, text.title),
    h('p', { className: 'dsh-motion-settings-note' }, text.intro),
    h('h3', null, text.chatGroup),
    h('div', { className: 'dsh-motion-settings-card' },
      h('label', { key: 'messageEnter', className: 'dsh-motion-settings-row' },
        h('span', { className: 'dsh-motion-settings-label' }, text.messageEnter),
        h('select', {
          className: 'dsh-motion-settings-select',
          value: draft.messageEnter,
          onChange: (event) => change('messageEnter', event.target.value),
        },
          h('option', { value: ENTER_MODES.FLY }, text.messageEnter),
          h('option', { value: ENTER_MODES.GROW }, text.grow),
        ),
      ),
      boolRow('smoothFollow', text.smoothFollow),
      boolRow('charFade', text.charFade),
      boolRow('statusSweep', text.statusSweep),
      boolRow('caretFollow', text.caretFollow),
      boolRow('rowFade', text.rowFade),
    ),
    h('h3', null, text.fontGroup),
    h('div', { className: 'dsh-motion-settings-card' },
      boolRow('claudeFont', text.claudeFont, text.claudeFontNote),
    ),
    h('h3', null, text.appearanceGroup),
    h('div', { className: 'dsh-motion-settings-card' },
      boolRow('antigravityComposer', text.antigravityComposer, text.antigravityComposerNote),
      boolRow('rippleBackground', text.rippleBackground, text.rippleBackgroundNote),
    ),
    h('h3', null, text.perfGroup),
    h('div', { className: 'dsh-motion-settings-card' },
      boolRow('longChatRender', text.longChatRender, draft.testRenderPerf ? text.longChatEffective : text.longChatBlocked),
      boolRow('sessionListGate', text.sessionListGate, draft.testPerfBoost ? text.sessionGateEffective : text.sessionGateBlocked),
      boolRow('hoverPreviewGuard', text.hoverPreviewGuard, text.hoverPreviewGuardNote),
      boolRow('reducedMotion', text.reducedMotion),
    ),
    h('h3', null, text.testGroup),
    h('p', { className: 'dsh-motion-settings-note dsh-motion-settings-experiment' }, text.testIntro),
    h('div', { className: 'dsh-motion-settings-card dsh-motion-settings-experiment-card' },
      boolRow('testPerfBoost', text.testPerfBoost, undefined, 'dsh-motion-settings-experiment'),
      boolRow('testRenderPerf', text.testRenderPerf, undefined, 'dsh-motion-settings-experiment'),
      boolRow('testLazyMedia', text.testLazyMedia, text.testLazyMediaNote, 'dsh-motion-settings-experiment'),
      boolRow('testBackgroundSleep', text.testBackgroundSleep, text.testBackgroundSleepNote, 'dsh-motion-settings-experiment'),
      boolRow('cssDefuse', text.cssDefuse, text.cssDefuseNote, 'dsh-motion-settings-experiment'),
      boolRow('lightGuardCss', text.lightGuardCss, text.lightGuardCssNote, 'dsh-motion-settings-experiment'),
      boolRow('streamTrim', text.streamTrim, text.streamTrimNote, 'dsh-motion-settings-experiment'),
    ),
    h('div', { className: 'dsh-motion-settings-meta' },
      h('button', {
        type: 'button',
        className: 'dsh-motion-settings-button',
        onClick: save,
      }, text.save),
      h('button', {
        type: 'button',
        className: 'dsh-motion-settings-button',
        onClick: reset,
      }, text.reset),
      h('span', null, text.version + ': ' + API_VERSION),
      h('span', null, text.active + ': ' + ((globalThis.__DSH_CHAT_SMOOTH__?.extras() ?? []).join(', ') || '-')),
    ),
    h('p', { className: statusClass, role: 'status' },
      status === 'saved' ? text.saved : dirty ? text.unsaved : '',
    ),
    h(MaintenancePanel),
  )
}
/**
 * Register the section once the host declares the settings slot.
 * @param ctx - the Client module context.
 * @returns a disposer for any registration made here.
 */
let settingsHostCtx = null

function refreshHostSessionsList() {
  try {
    const sessions = settingsHostCtx && typeof settingsHostCtx.get === 'function'
      ? settingsHostCtx.get('sessions', false)
      : null
    if (!sessions || typeof sessions.refresh !== 'function') return Promise.resolve(false)
    return Promise.resolve(sessions.refresh()).then(() => true).catch(() => false)
  } catch {
    return Promise.resolve(false)
  }
}

function installSettings(ctx) {
  if (ctx === null || ctx === undefined || ctx.slots === null || ctx.slots === undefined) return () => {}
  settingsHostCtx = ctx
  const label = settingsText().nav
  ctx.slots.inject('settings.section', () => ctx.slots.register({
    name: 'settings.section',
    id: 'dsh-chat-smooth',
    order: 60,
    label: () => label,
  }, SettingsSection))
  return () => {
    if (settingsHostCtx === ctx) settingsHostCtx = null
  }
}
