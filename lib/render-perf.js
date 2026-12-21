/**
 * Formula render cache for DSH rc.3 / rc.4.
 *
 * Ported from wendou-chen/dsh-render-perf (MIT, v0.1.0). The host half wraps
 * clientModules.fetchBundle and rewrites the KaTeX React renderer inside
 * @deepseek-ai/dsh-client-ui-primitives/client.js as the bundle is served.
 * The renderer moved out of the old index-*.js asset into that package, so this
 * plugin intercepts the package bundle response rather than an exact asset
 * route. Nothing on disk is modified; the rewrite is cached per request and
 * falls back to the original bytes when the anchor no longer matches.
 */

export const MATH_CACHE_MARKER = '__dshMotionMathCache'

const FUNCTION_RE = /function\s+([A-Za-z_$][\w$]*)\(([A-Za-z_$][\w$]*),([A-Za-z_$][\w$]*)\)\{/g
const BODY_RE = /^let\s+([A-Za-z_$][\w$]*);try\{\1=([A-Za-z_$][\w$]*)\.renderToString\(/
const TAIL_RE = /return\[\.\.\.new DOMParser\(\)\.parseFromString\(([A-Za-z_$][\w$]*),([\x22\x27\x60])text\/html\2\)\.body\.childNodes\]\.map\(([A-Za-z_$][\w$]*)\)\}/

function declaration() {
  return 'const __dshMotionMathCache=new Map(),__dshMotionMathMax=20000,__dshMotionMathStats={hits:0,misses:0,evictions:0,max:20000,patched:true};__dshMotionMathStats.cache=__dshMotionMathCache;typeof globalThis!==\'undefined\'&&(globalThis.__DSH_MOTION_MATH_CACHE__=__dshMotionMathStats);\n'
}

function headCode(argValue, argDisplay) {
  return 'const __dshMotionMathKey=(' + argDisplay + '?\'D\':\'I\')+' + argValue + ',__dshMotionMathHit=__dshMotionMathCache.get(__dshMotionMathKey);if(__dshMotionMathHit!==void 0){__dshMotionMathStats.hits++;return __dshMotionMathHit}__dshMotionMathStats.misses++;'
}

function tailCode(varHtml, quote, mapper) {
  return 'const __dshMotionMathOut=[...new DOMParser().parseFromString(' + varHtml + ',' + quote + 'text/html' + quote + ').body.childNodes].map(' + mapper + ');if(__dshMotionMathCache.size>=__dshMotionMathMax){__dshMotionMathCache.delete(__dshMotionMathCache.keys().next().value);__dshMotionMathStats.evictions++}__dshMotionMathCache.set(__dshMotionMathKey,__dshMotionMathOut);return __dshMotionMathOut}'
}

/**
 * Patch one JavaScript bundle's KaTeX React renderer with an LRU cache.
 * @param source complete JavaScript text.
 * @returns patched text, or the original bytes when the anchor is missing.
 */
export function patchMathRenderer(source) {
  if (typeof source !== 'string' || source.length === 0) return { code: source, applied: false, reason: 'empty-source' }
  if (source.includes(MATH_CACHE_MARKER)) return { code: source, applied: true, reason: 'already-patched' }
  const finder = new RegExp(FUNCTION_RE.source, 'g')
  let match
  while ((match = finder.exec(source)) !== null) {
    const fnName = match[1]
    const argValue = match[2]
    const argDisplay = match[3]
    const afterBrace = match.index + match[0].length
    const windowed = source.slice(afterBrace, afterBrace + 8000)
    if (!BODY_RE.test(windowed)) continue
    const tm = TAIL_RE.exec(windowed)
    if (tm === null) return { code: source, applied: false, reason: 'tail-not-found', functionName: fnName }
    const varHtml = tm[1]
    const quote = tm[2]
    const mapper = tm[3]
    const tailStart = afterBrace + tm.index
    const tailEnd = tailStart + tm[0].length
    const code =
      source.slice(0, match.index) +
      declaration() +
      source.slice(match.index, afterBrace) +
      headCode(argValue, argDisplay) +
      source.slice(afterBrace, tailStart) +
      tailCode(varHtml, quote, mapper) +
      source.slice(tailEnd)
    return { code, applied: true, functionName: fnName, reason: 'patched' }
  }
  return { code: source, applied: false, reason: 'anchor-not-found' }
}

const UI_PRIMITIVES = '@deepseek-ai/dsh-client-ui-primitives'

function isTargetRequest(request) {
  try {
    if (request === null || typeof request !== 'object' || request.method === 'HEAD') return false
    const rawUrl = typeof request.url === 'string' ? request.url : ''
    if (!rawUrl.includes('/plugins/')) return false
    const url = new URL(rawUrl, 'http://dsh.local')
    let decoded = url.pathname
    try { decoded += decodeURIComponent(url.search) } catch { decoded += url.search }
    if (!decoded.includes(UI_PRIMITIVES)) return false
    if (url.pathname.startsWith('/plugins/' + UI_PRIMITIVES + '/')) return /\/client\.js$/.test(url.pathname)
    return /client\.js/.test(decoded)
  } catch {
    return false
  }
}

/**
 * Wrap clientModules.fetchBundle so responses carrying the primitives package
 * are patched in memory. Works for the Web route and an in-process shell
 * carrier; restores the original method when the plugin is removed.
 */
export function wrapClientModules(clientModules, logWarn = () => {}) {
  if (!clientModules || typeof clientModules.fetchBundle !== 'function') return () => {}
  if (clientModules.fetchBundle.__dshMotionMathWrapped === true) return () => {}
  const owner = clientModules
  const previous = owner.fetchBundle
  const ownDescriptor = Object.getOwnPropertyDescriptor(owner, 'fetchBundle')
  let reportedApplied = false
  let reportedMissing = false
  const wrapped = async function fetchBundle(request) {
    const response = await previous.call(this, request)
    if (!isTargetRequest(request)) return response
    const type = response.headers.get('content-type') || ''
    if (!/javascript|ecmascript/i.test(type) || response.body === null) return response
    let text
    try {
      text = await response.text()
      let result
      try {
        result = patchMathRenderer(text)
      } catch (error) {
        logWarn('[dsh-chat-smooth] formula cache patch failed:', error)
        result = { code: text, applied: false, reason: 'patch-threw' }
      }
      if (!result.applied) {
        if (!reportedMissing) {
          reportedMissing = true
          logWarn('[dsh-chat-smooth] formula cache anchor not found (' + String(result.reason) + '); leaving the bundle untouched.')
        }
        return new Response(text, { status: response.status, statusText: response.statusText, headers: response.headers })
      }
      if (!reportedApplied && result.reason === 'patched') {
        reportedApplied = true
        logWarn('[dsh-chat-smooth] formula render cache injected into ' + String(result.functionName || 'renderer'))
      }
      const headers = new Headers(response.headers)
      headers.delete('content-length')
      headers.delete('etag')
      headers.set('cache-control', 'no-store')
      return new Response(result.code, { status: response.status, statusText: response.statusText, headers })
    } catch (error) {
      logWarn('[dsh-chat-smooth] formula cache response failed:', error)
      if (text === undefined) throw error
      return new Response(text, { status: response.status, statusText: response.statusText, headers: response.headers })
    }
  }
  Object.defineProperty(wrapped, '__dshMotionMathWrapped', { value: true })
  try {
    Object.defineProperty(owner, 'fetchBundle', { value: wrapped, configurable: true, writable: true })
  } catch (error) {
    logWarn('[dsh-chat-smooth] cannot wrap clientModules.fetchBundle:', error)
    return () => {}
  }
  return () => {
    try {
      if (owner.fetchBundle !== wrapped) return
      if (ownDescriptor !== undefined) Object.defineProperty(owner, 'fetchBundle', ownDescriptor)
      else delete owner.fetchBundle
    } catch {}
  }
}
