/**
 * Read-only performance maintenance panel: on-demand health check only.
 *
 * Calls the authenticated host scan route when the reader presses a button;
 * no polling, no observers, and no filesystem writes.
 */

const MAINTENANCE_API = 'api/dsh-chat-smooth/'

function maintenanceUrl(subpath) {
  try { return new URL(MAINTENANCE_API + subpath, document.baseURI).toString() } catch { return '/api/dsh-chat-smooth/' + subpath }
}

async function maintenanceRequest(subpath, options) {
  const init = options || {}
  const response = await fetch(maintenanceUrl(subpath), {
    method: init.method || 'GET',
    headers: { 'cache-control': 'no-store' },
    credentials: 'same-origin',
    cache: 'no-store',
  })
  let body = null
  try { body = await response.json() } catch {}
  if (response.status === 404) throw new Error('宿主接口未注册（404）：请先重启 DSH 让宿主路由生效')
  if (!response.ok || (body && body.ok === false)) throw new Error((body && body.reason) || ('HTTP ' + response.status))
  return body
}

function MaintenanceScanReport({ report }) {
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

function MaintenancePanel() {
  const [busy, setBusy] = React.useState('')
  const [message, setMessage] = React.useState('')
  const [report, setReport] = React.useState(null)
  const text = settingsText()

  const doScan = async () => {
    setBusy('scan'); setMessage('')
    try {
      const res = await maintenanceRequest('scan');
      setReport(res.report);
      setMessage(text.scanSummary)
    } catch (error) { setMessage(String(error?.message || error)) }
    finally { setBusy('') }
  }

  return h('div', { className: 'dsh-motion-maint' },
    h('h3', null, text.maintenanceGroup),
    h('p', { className: 'dsh-motion-settings-note' }, text.maintenanceIntro),
    h('div', { className: 'dsh-motion-settings-card' },
      h('div', { className: 'dsh-motion-maint-actions' },
        h('button', { type: 'button', className: 'dsh-motion-settings-button', onClick: doScan, disabled: busy !== '' }, busy === 'scan' ? text.scanning : text.scan),
      ),
      message === '' ? null : h('p', { className: 'dsh-motion-maint-status', role: 'status' }, message),
      h(MaintenanceScanReport, { report }),
    ),
  )
}
