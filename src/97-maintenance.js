/**
 * Performance maintenance panel: on-demand health check and reversible cold archive.
 *
 * The heavy lifting lives in lib/host.js on the DSH host. This panel only calls
 * the authenticated routes when the reader presses a button; no polling.
 */

const MAINTENANCE_API = 'api/dsh-chat-smooth/'

function maintenanceUrl(subpath) {
  try { return new URL(MAINTENANCE_API + subpath, document.baseURI).toString() } catch { return '/api/dsh-chat-smooth/' + subpath }
}

async function maintenanceRequest(subpath, options) {
  const init = options || {}
  const response = await fetch(maintenanceUrl(subpath), {
    method: init.method || 'GET',
    headers: init.body === undefined ? { 'cache-control': 'no-store' } : { 'content-type': 'application/json', 'cache-control': 'no-store' },
    credentials: 'same-origin',
    cache: 'no-store',
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  })
  let body = null
  try { body = await response.json() } catch {}
  if (response.status === 404) throw new Error('宿主接口未注册（404）：请先重启 DSH 让宿主路由生效')
  if (!response.ok || (body && body.ok === false)) throw new Error((body && body.reason) || ('HTTP ' + response.status))
  return body
}

function maintenanceKey(item) { return String(item.workspace || '') + '/' + String(item.sessionId || '') }

function maintenanceCount(map) { return Object.keys(map).filter((key) => map[key] === true).length }

function MaintenanceScanReport({ report, text }) {
  if (!report) return null
  const sessions = report.sessions || {}
  const storages = report.storages || {}
  const warnings = Array.isArray(report.warnings) ? report.warnings : []
  const largest = Array.isArray(sessions.topLargest) ? sessions.topLargest : []
  return h('div', { className: 'dsh-motion-maint-section' },
    h('div', null, '会话 ' + (sessions.totalCount ?? 0) + ' 个 · ' + (sessions.totalMB ?? 0) + ' MB · 存储 ' + (storages.totalFiles ?? 0) + ' 个文件 / ' + (storages.totalMB ?? 0) + ' MB'),
    h('div', { className: 'dsh-motion-maint-meta' }, 'Host RSS ' + (report.hostMemory?.rssMB ?? '-') + ' MB · 扫描 ' + (report.durationMs ?? 0) + ' ms'),
    warnings.slice(0, 6).map((warning, index) => h('div', { key: 'warning:' + index, className: 'dsh-motion-maint-warning' }, warning.message || warning.code || '')),
    largest.slice(0, 5).map((item, index) => h('div', { key: 'large:' + index, className: 'dsh-motion-maint-meta' },
      (item.title || item.sessionId || '未命名会话') + ' · ' + (item.mb ?? 0) + ' MB · ' + (item.ageDays ?? 0) + ' 天',
    )),
  )
}

function MaintenancePreview({ preview, selected, busy, text, onToggle, onSelectAll, onClearAll, onArchive }) {
  if (!preview) return null
  const items = Array.isArray(preview.items) ? preview.items : []
  return h('div', { className: 'dsh-motion-maint-section' },
    h('div', null, '匹配 ' + (preview.matchedCount ?? items.length) + ' 个 · 共 ' + (preview.totalMB ?? 0) + ' MB · 已选 ' + maintenanceCount(selected) + ' 个'),
    items.length === 0 ? h('div', { className: 'dsh-motion-maint-meta' }, text.maintenanceNoItems) : h('div', { className: 'dsh-motion-maint-list' },
      items.slice(0, 60).map((item) => {
        const key = maintenanceKey(item)
        return h('label', { key, className: 'dsh-motion-maint-item' },
          h('input', { type: 'checkbox', checked: selected[key] === true, onChange: () => onToggle(key) }),
          h('span', null,
            h('span', null, item.title || '未命名会话'),
            h('div', { className: 'dsh-motion-maint-meta' }, (item.ageDays ?? 0) + ' 天 · ' + (item.mb ?? 0) + ' MB · ' + key),
          ),
        )
      }),
    ),
    h('div', { className: 'dsh-motion-maint-actions' },
      h('button', { type: 'button', className: 'dsh-motion-settings-button', onClick: onSelectAll }, text.selectAll),
      h('button', { type: 'button', className: 'dsh-motion-settings-button', onClick: onClearAll }, text.clearAll),
      h('button', { type: 'button', className: 'dsh-motion-settings-button', onClick: onArchive, disabled: busy !== '' || maintenanceCount(selected) === 0 }, busy === 'archive' ? text.archiving : text.archiveRun),
    ),
  )
}

function MaintenanceArchived({ archived, selected, busy, text, onToggle, onSelectAll, onClearAll, onRestore }) {
  if (!archived) return null
  const entries = Array.isArray(archived.entries) ? archived.entries : []
  return h('div', { className: 'dsh-motion-maint-section' },
    h('div', null, '已归档 ' + (archived.totalCount ?? entries.length) + ' 个 · 共 ' + (archived.totalMB ?? 0) + ' MB · 已选 ' + maintenanceCount(selected) + ' 个'),
    entries.length === 0 ? h('div', { className: 'dsh-motion-maint-meta' }, text.maintenanceNoItems) : h('div', { className: 'dsh-motion-maint-list' },
      entries.slice(0, 60).map((entry) => {
        const key = maintenanceKey(entry)
        return h('label', { key, className: 'dsh-motion-maint-item' },
          h('input', { type: 'checkbox', checked: selected[key] === true, onChange: () => onToggle(key) }),
          h('span', null,
            h('span', null, entry.title || '未命名会话'),
            h('div', { className: 'dsh-motion-maint-meta' }, (entry.mb ?? 0) + ' MB · ' + key + (entry.archivedAt ? ' · ' + entry.archivedAt : '')),
          ),
        )
      }),
    ),
    h('div', { className: 'dsh-motion-maint-actions' },
      h('button', { type: 'button', className: 'dsh-motion-settings-button', onClick: onSelectAll }, text.selectAll),
      h('button', { type: 'button', className: 'dsh-motion-settings-button', onClick: onClearAll }, text.clearAll),
      h('button', { type: 'button', className: 'dsh-motion-settings-button', onClick: onRestore, disabled: busy !== '' || maintenanceCount(selected) === 0 }, busy === 'restore' ? text.restoring : text.restoreRun),
    ),
  )
}

function MaintenancePanel() {
  const [busy, setBusy] = React.useState('')
  const [message, setMessage] = React.useState('')
  const [report, setReport] = React.useState(null)
  const [preview, setPreview] = React.useState(null)
  const [archived, setArchived] = React.useState(null)
  const [selected, setSelected] = React.useState({})
  const [restoreSelected, setRestoreSelected] = React.useState({})
  const text = settingsText()

  const toggle = (setter, key) => setter((current) => ({ ...current, [key]: current[key] !== true }))
  const selectAll = (setter, items) => setter(Object.fromEntries((items || []).map((item) => [maintenanceKey(item), true])))

  const doScan = async () => {
    setBusy('scan'); setMessage('')
    try { const res = await maintenanceRequest('scan'); setReport(res.report); setMessage(text.scanSummary) }
    catch (error) { setMessage(String(error?.message || error)) }
    finally { setBusy('') }
  }
  const doPreview = async () => {
    setBusy('preview'); setMessage('')
    try {
      const res = await maintenanceRequest('archive/preview', { method: 'POST', body: { limit: 200 } })
      setPreview(res); setSelected({}); setMessage(text.archivePreview + ': ' + (res.matchedCount ?? 0) + ' / ' + (res.totalMB ?? 0) + ' MB')
    } catch (error) { setMessage(String(error?.message || error)) }
    finally { setBusy('') }
  }
  const loadArchive = async () => {
    const res = await maintenanceRequest('archive/list')
    setArchived(res); setRestoreSelected({})
  }
  const doList = async () => {
    setBusy('list'); setMessage('')
    try { await loadArchive() } catch (error) { setMessage(String(error?.message || error)) }
    finally { setBusy('') }
  }
  const doArchive = async () => {
    const items = (preview?.items || []).filter((item) => selected[maintenanceKey(item)] === true)
    if (items.length === 0) { setMessage(text.maintenanceNoItems); return }
    setBusy('archive'); setMessage('')
    try {
      const res = await maintenanceRequest('archive/run', { method: 'POST', body: { items } })
      setMessage(text.archiveDone + ': ' + (res.movedCount ?? 0) + (res.failedCount ? ' · 失败 ' + res.failedCount : ''))
      setPreview(null); setSelected({})
      await refreshHostSessionsList()
      await loadArchive()
    } catch (error) { setMessage(String(error?.message || error)) }
    finally { setBusy('') }
  }
  const doRestore = async () => {
    const items = (archived?.entries || []).filter((entry) => restoreSelected[maintenanceKey(entry)] === true)
    if (items.length === 0) { setMessage(text.maintenanceNoItems); return }
    setBusy('restore'); setMessage('')
    try {
      const res = await maintenanceRequest('archive/restore', { method: 'POST', body: { items } })
      setMessage(text.restoreDone + ': ' + (res.restoredCount ?? 0) + (res.failedCount ? ' · 失败 ' + res.failedCount : ''))
      await refreshHostSessionsList()
      await loadArchive()
    } catch (error) { setMessage(String(error?.message || error)) }
    finally { setBusy('') }
  }

  return h('div', { className: 'dsh-motion-maint' },
    h('h3', null, text.maintenanceGroup),
    h('p', { className: 'dsh-motion-settings-note' }, text.maintenanceIntro),
    h('div', { className: 'dsh-motion-settings-card' },
      h('div', { className: 'dsh-motion-maint-actions' },
        h('button', { type: 'button', className: 'dsh-motion-settings-button', onClick: doScan, disabled: busy !== '' }, busy === 'scan' ? text.scanning : text.scan),
        h('button', { type: 'button', className: 'dsh-motion-settings-button', onClick: doPreview, disabled: busy !== '' }, busy === 'preview' ? text.scanning : text.archivePreview),
        h('button', { type: 'button', className: 'dsh-motion-settings-button', onClick: doList, disabled: busy !== '' }, busy === 'list' ? text.scanning : text.archiveList),
      ),
      message === '' ? null : h('p', { className: 'dsh-motion-maint-status', role: 'status' }, message),
      h(MaintenanceScanReport, { report, text }),
      h(MaintenancePreview, { preview, selected, busy, text, onToggle: (key) => toggle(setSelected, key), onSelectAll: () => selectAll(setSelected, preview?.items || []), onClearAll: () => setSelected({}), onArchive: doArchive }),
      h(MaintenanceArchived, { archived, selected: restoreSelected, busy, text, onToggle: (key) => toggle(setRestoreSelected, key), onSelectAll: () => selectAll(setRestoreSelected, archived?.entries || []), onClearAll: () => setRestoreSelected({}), onRestore: doRestore }),
    ),
  )
}
