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

import { Script } from 'node:vm'

export const MATH_CACHE_MARKER = '__dshMotionMathCache'

const FUNCTION_RE = /function\s+([A-Za-z_$][\w$]*)\(([A-Za-z_$][\w$]*),([A-Za-z_$][\w$]*)\)\{/g
const BODY_RE = /^let\s+([A-Za-z_$][\w$]*);try\{\1=([A-Za-z_$][\w$]*(?:\.default)?)\.renderToString\(/
const TAIL_RE = /return\[\.\.\.new DOMParser\(\)\.parseFromString\(([A-Za-z_$][\w$]*),([\x22\x27\x60])text\/html\2\)\.body\.childNodes\]\.map\(([A-Za-z_$][\w$]*)\)\}/

function declaration(maxEntries) {
  return 'const __dshMotionMathCache=new Map(),__dshMotionMathMax=' + maxEntries + ',__dshMotionMathStats={hits:0,misses:0,evictions:0,max:' + maxEntries + ',patched:true};__dshMotionMathStats.cache=__dshMotionMathCache;function __dshMotionMathSet(k,v){if(__dshMotionMathCache.has(k))__dshMotionMathCache.delete(k);else if(__dshMotionMathCache.size>=__dshMotionMathMax){__dshMotionMathCache.delete(__dshMotionMathCache.keys().next().value);__dshMotionMathStats.evictions++}__dshMotionMathCache.set(k,v);return v}typeof globalThis!==\'undefined\'&&(globalThis.__DSH_MOTION_MATH_CACHE__=__dshMotionMathStats);\n'
}

function headCode(argValue, argDisplay) {
  return 'const __dshMotionMathKey=(' + argDisplay + '?\'D\':\'I\')+' + argValue + ',__dshMotionMathHit=__dshMotionMathCache.get(__dshMotionMathKey);if(__dshMotionMathHit!==void 0){__dshMotionMathCache.delete(__dshMotionMathKey);__dshMotionMathCache.set(__dshMotionMathKey,__dshMotionMathHit);__dshMotionMathStats.hits++;return __dshMotionMathHit}__dshMotionMathStats.misses++;'
}

function tailCode(varHtml, quote, mapper) {
  return 'const __dshMotionMathOut=[...new DOMParser().parseFromString(' + varHtml + ',' + quote + 'text/html' + quote + ').body.childNodes].map(' + mapper + ');return __dshMotionMathSet(__dshMotionMathKey,__dshMotionMathOut)}'
}

function skipQuoted(source, start) {
  const quote = source[start]
  let i = start + 1
  while (i < source.length) {
    const ch = source[i]
    if (ch === '\\') { i += 2; continue }
    if (ch === quote) return i + 1
    i++
  }
  return i
}

function skipTemplate(source, start) {
  let i = start + 1
  while (i < source.length) {
    const ch = source[i]
    if (ch === '\\') { i += 2; continue }
    if (ch === '`') return i + 1
    if (ch === '$' && source[i + 1] === '{') {
      const end = findMatchingBrace(source, i + 1)
      i = end === -1 ? source.length : end + 1
      continue
    }
    i++
  }
  return i
}

function findMatchingBrace(source, openIndex) {
  let depth = 1
  let i = openIndex + 1
  while (i < source.length) {
    const ch = source[i]
    if (ch === "'" || ch === '"') { i = skipQuoted(source, i); continue }
    if (ch === '`') { i = skipTemplate(source, i); continue }
    if (ch === '/' && source[i + 1] === '/') {
      const nl = source.indexOf('\n', i + 2)
      i = nl === -1 ? source.length : nl + 1
      continue
    }
    if (ch === '/' && source[i + 1] === '*') {
      const end = source.indexOf('*/', i + 2)
      i = end === -1 ? source.length : end + 2
      continue
    }
    if (ch === '{') depth++
    else if (ch === '}') { depth--; if (depth === 0) return i }
    i++
  }
  return -1
}

function containsWord(source, word) {
  let i = 0
  while (i < source.length) {
    const ch = source[i]
    if (ch === "'" || ch === '"') { i = skipQuoted(source, i); continue }
    if (ch === '`') { i = skipTemplate(source, i); continue }
    if (source.startsWith(word, i) && (i === 0 || !/[\w$]/.test(source[i - 1])) && !/[\w$]/.test(source[i + word.length] || '')) return true
    i++
  }
  return false
}

function wrapErrorCatchBlock(middle) {
  let i = 0
  while (i < middle.length) {
    const ch = middle[i]
    if (ch === "'" || ch === '"') { i = skipQuoted(middle, i); continue }
    if (ch === '`') { i = skipTemplate(middle, i); continue }
    if (ch === '/' && middle[i + 1] === '/') {
      const nl = middle.indexOf('\n', i + 2)
      i = nl === -1 ? middle.length : nl + 1
      continue
    }
    if (ch === '/' && middle[i + 1] === '*') {
      const end = middle.indexOf('*/', i + 2)
      i = end === -1 ? middle.length : end + 2
      continue
    }
    if (middle.startsWith('catch', i) && (i === 0 || !/[\w$]/.test(middle[i - 1]))) {
      let j = i + 5
      while (j < middle.length && /\s/.test(middle[j])) j++
      if (middle[j] === '{') {
        const closeIndex = findMatchingBrace(middle, j)
        if (closeIndex === -1) return middle
        const inner = middle.slice(j + 1, closeIndex)
        if (containsWord(inner, 'catch') || containsWord(inner, 'function')) {
          i = closeIndex + 1
          continue
        }
        const m = /^\s*return(?![\w$])([\s\S]*?);?\s*$/.exec(inner)
        if (m && m[1].trim().length > 0 && /^[\s};]*$/.test(middle.slice(closeIndex + 1))) {
          const expr = m[1].trim().replace(/;\s*$/, '')
          const replacement = 'return __dshMotionMathSet(__dshMotionMathKey,(' + expr + '))'
          return middle.slice(0, j + 1) + replacement + middle.slice(closeIndex)
        }
        return middle
      }
    }
    i++
  }
  return middle
}

/**
 * Patch one JavaScript bundle's KaTeX React renderer with an LRU cache.
 * @param source complete JavaScript text.
 * @param options optional { maxEntries } cache capacity (default 20000).
 * @returns patched text, or the original bytes when the anchor is missing.
 */
export function patchMathRenderer(source, options = {}) {
  if (typeof source !== 'string' || source.length === 0) return { code: source, applied: false, reason: 'empty-source' }
  if (source.includes(MATH_CACHE_MARKER)) return { code: source, applied: true, reason: 'already-patched' }
  const rawMax = Number(options?.maxEntries)
  const maxEntries = Number.isFinite(rawMax) && rawMax >= 1 ? Math.floor(rawMax) : 20000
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
    const patchedMiddle = wrapErrorCatchBlock(source.slice(afterBrace, tailStart))
    const code =
      source.slice(0, match.index) +
      declaration(maxEntries) +
      source.slice(match.index, afterBrace) +
      headCode(argValue, argDisplay) +
      patchedMiddle +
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

const PATCHED_CACHE_CONTROL = 'public, max-age=31536000, immutable'
const MAX_PATCH_CACHE_ENTRIES = 2
const MAX_URL_CACHE_ENTRIES = 8

function computeStrongEtag(code) {
  let hash = 0x811c9dc5
  for (let i = 0; i < code.length; i++) {
    hash ^= code.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return '"dsh-math-v1-' + code.length.toString(16) + '-' + (hash >>> 0).toString(16).padStart(8, '0') + '"'
}

function etagMatches(ifNoneMatch, etag) {
  if (typeof ifNoneMatch !== 'string' || !ifNoneMatch || typeof etag !== 'string' || !etag) return false
  return ifNoneMatch.split(',').some((part) => {
    const token = part.trim()
    return token === '*' || token === etag || token === 'W/' + etag
  })
}

function readIfNoneMatch(request) {
  try {
    const headers = request?.headers
    if (!headers) return null
    if (typeof headers.get === 'function') return headers.get('if-none-match')
    return headers['if-none-match'] ?? headers['If-None-Match'] ?? null
  } catch {
    return null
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
  let reportedSyntaxError = false
  const patchCache = new Map()
  const urlCache = new Map()

  function getPatchResult(text) {
    if (patchCache.has(text)) {
      const cached = patchCache.get(text)
      patchCache.delete(text)
      patchCache.set(text, cached)
      return cached
    }
    let result
    try {
      result = patchMathRenderer(text)
    } catch (error) {
      logWarn('[dsh-chat-smooth] formula cache patch failed:', error)
      result = { code: text, applied: false, reason: 'patch-threw' }
    }
    let syntaxError = null
    if (result.applied) {
      try {
        new Script(result.code)
      } catch (error) {
        syntaxError = error
      }
    }
    if (syntaxError !== null) {
      result = { code: text, applied: false, reason: 'syntax-error', functionName: result.functionName }
    }
    const entry = { ...result, etag: result.applied ? computeStrongEtag(result.code) : null, syntaxError }
    patchCache.set(text, entry)
    while (patchCache.size > MAX_PATCH_CACHE_ENTRIES) {
      patchCache.delete(patchCache.keys().next().value)
    }
    return entry
  }

  const wrapped = async function fetchBundle(request) {
    if (!isTargetRequest(request)) return previous.call(this, request)
    const url = typeof request.url === 'string' ? request.url : ''
    const inm = readIfNoneMatch(request)
    if (inm && url) {
      const cached = urlCache.get(url)
      if (cached && etagMatches(inm, cached.etag)) {
        urlCache.delete(url)
        urlCache.set(url, cached)
        return new Response(null, {
          status: 304,
          statusText: 'Not Modified',
          headers: { etag: cached.etag, 'cache-control': PATCHED_CACHE_CONTROL },
        })
      }
    }
    const response = await previous.call(this, request)
    if (!response || response.body === null) return response
    const type = response.headers.get('content-type') || ''
    if (!/javascript|ecmascript/i.test(type)) return response
    let text
    try {
      text = await response.text()
      const result = getPatchResult(text)
      if (result.reason === 'syntax-error') {
        if (!reportedSyntaxError) {
          reportedSyntaxError = true
          logWarn('[dsh-chat-smooth] formula cache patch produced invalid JavaScript (' + String(result.syntaxError?.message || result.syntaxError) + '); leaving the bundle untouched.')
        }
      } else if (!result.applied) {
        if (!reportedMissing) {
          reportedMissing = true
          logWarn('[dsh-chat-smooth] formula cache anchor not found (' + String(result.reason) + '); leaving the bundle untouched.')
        }
      } else if (!reportedApplied && result.reason === 'patched') {
        reportedApplied = true
        logWarn('[dsh-chat-smooth] formula render cache injected into ' + String(result.functionName || 'renderer'))
      }
      if (!result.applied) {
        return new Response(text, { status: response.status, statusText: response.statusText, headers: response.headers })
      }
      const headers = new Headers(response.headers)
      headers.delete('content-length')
      headers.set('etag', result.etag)
      headers.set('cache-control', PATCHED_CACHE_CONTROL)
      const status = response.status
      const statusText = response.statusText
      const out = new Response(result.code, { status, statusText, headers })
      if (url) {
        urlCache.set(url, { etag: result.etag, code: result.code, status, statusText, headers })
        while (urlCache.size > MAX_URL_CACHE_ENTRIES) {
          urlCache.delete(urlCache.keys().next().value)
        }
      }
      return out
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
