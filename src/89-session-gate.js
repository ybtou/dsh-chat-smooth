/**
 * Session-list throttle for DSH 0.3.0-rc.3 / rc.4 (rc.2 state shape unchanged; adapted from dsh-perf-boost's listGate).
 *
 * During a stream the session controller republishes sessions.list on every
 * projection change (token counts, timing, subagent activity) even though the
 * sidebar rows read only the list identity, order and per-row summary fields.
 * We wrap the store's set/getSnapshot pair: a change that touches ids, phase or
 * any visible SessionSummary field is published at once; a projection-only
 * change is held for at most one second, then flushed once with the latest state.
 *
 * rc.3/rc.4 state shape (SessionListState): { ids, byId, phase, projectionsBySession }.
 * Each byId row is a SessionSummary whose projectionValues is the only field we
 * ignore. getSnapshot returns the pending state so the controller's own
 * read-modify-write (publishRetention, projectList) never builds on a stale list.
 */
const SESSION_GATE_DELAY_MS = 1000
const SESSION_GATE_RETRIES = 10
const SESSION_GATE_RETRY_MS = 1000

/** Shallow value equality for the frozen count records the session controller stores (retainedBy). */
function sameFlatRecord(a, b) {
  if (a === b) return true
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false
  const keys = Object.keys(a)
  if (keys.length !== Object.keys(b).length) return false
  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i]
    if (!Object.prototype.hasOwnProperty.call(b, key) || !Object.is(a[key], b[key])) return false
  }
  return true
}

/** Whether two SessionSummary rows show the same thing (projectionValues aside). */
function sameSessionSummary(a, b) {
  if (a === b) return true
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false
  const keys = Object.keys(a)
  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i]
    if (key === 'projectionValues') continue
    if (!Object.prototype.hasOwnProperty.call(b, key)) return false
    if (key === 'retainedBy' ? !sameFlatRecord(a[key], b[key]) : !Object.is(a[key], b[key])) return false
  }
  for (const key of Object.keys(b)) {
    if (key !== 'projectionValues' && !Object.prototype.hasOwnProperty.call(a, key)) return false
  }
  return true
}

/** Whether a list update changes anything the sidebar can show. */
function sameSessionListVisible(a, b) {
  if (a === b) return true
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false
  if (!Object.is(a.phase, b.phase)) return false
  const ai = a.ids === undefined ? [] : a.ids
  const bi = b.ids === undefined ? [] : b.ids
  if (ai.length !== bi.length) return false
  for (let i = 0; i < ai.length; i += 1) if (ai[i] !== bi[i]) return false
  const ab = a.byId === undefined ? {} : a.byId
  const bb = b.byId === undefined ? {} : b.byId
  const ak = Object.keys(ab)
  if (ak.length !== Object.keys(bb).length) return false
  for (let i = 0; i < ak.length; i += 1) {
    const id = ak[i]
    if (!Object.prototype.hasOwnProperty.call(bb, id) || !sameSessionSummary(ab[id], bb[id])) return false
  }
  // projectionsBySession is the hot projection-only payload: not read by the sidebar rows.
  return true
}

function sessionListStore(ctx) {
  if (ctx === null || ctx === undefined || typeof ctx.get !== 'function') return null
  let sessions
  try { sessions = ctx.get('sessions') } catch { return null }
  const store = sessions && sessions.list
  if (!store || typeof store.set !== 'function' || typeof store.getSnapshot !== 'function') return null
  return store
}

/** Wrap the store; returns its controller or null when another gate owns it. */
function installSessionListGate(store) {
  if (store.__dshMotionGate !== undefined) return store.__dshMotionGate
  if (store.__dpbGate !== undefined) return null
  const rawSet = store.set
  const rawGet = store.getSnapshot
  const callSet = (next) => rawSet.call(store, next)
  const callGet = () => rawGet.call(store)
  let pending = null
  let timer = 0
  let disposed = false
  const counts = { published: 0, coalesced: 0 }

  const clearTimer = () => {
    if (timer === 0) return
    window.clearTimeout(timer)
    timer = 0
  }
  const flush = () => {
    clearTimer()
    if (pending === null) return
    const next = pending
    pending = null
    counts.published += 1
    callSet(next)
  }
  const gate = {
    counts,
    set(next) {
      if (disposed) { callSet(next); return }
      const current = pending !== null ? pending : callGet()
      if (!sameSessionListVisible(current, next)) {
        pending = null
        clearTimer()
        counts.published += 1
        callSet(next)
        return
      }
      pending = next
      counts.coalesced += 1
      if (timer === 0) timer = window.setTimeout(flush, SESSION_GATE_DELAY_MS)
    },
    flush,
    dispose() {
      if (disposed) return
      flush()
      disposed = true
      if (store.__dshMotionGate === gate) {
        delete store.__dshMotionGate
        store.set = rawSet
        store.getSnapshot = rawGet
      }
    },
  }
  store.set = gate.set
  store.getSnapshot = () => pending !== null ? pending : callGet()
  store.__dshMotionGate = gate
  return gate
}

/**
 * Install the session-list throttle from the plugin context (the sessions service
 * may arrive after apply in some boot orders, so retry up to 10 times).
 */
function createSessionListGate(ctx) {
  let disposed = false
  let gate = null
  let retry = 0
  let tries = 0
  const clearRetry = () => { if (retry !== 0) { window.clearTimeout(retry); retry = 0 } }
  const attach = () => {
    if (disposed) return
    const store = sessionListStore(ctx)
    if (store === null) {
      if (tries < SESSION_GATE_RETRIES) {
        tries += 1
        retry = window.setTimeout(() => { retry = 0; attach() }, SESSION_GATE_RETRY_MS)
      }
      return
    }
    tries = 0
    gate = installSessionListGate(store)
  }
  attach()
  return () => {
    if (disposed) return
    disposed = true
    clearRetry()
    if (gate !== null) gate.dispose()
    gate = null
  }
}
