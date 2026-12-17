/**
 * Stream window trimming, ported from dsh-light-guard 0.10.1 (MIT, unifilitence).
 *
 * Patches SessionEventStream.follow/readPage on the client side only: the
 * opening request asks for fewer messages, and oversized display payloads are
 * elided in memory. The on-disk log and the model context are untouched.
 */

const STREAM_TRIM_PATCHED = Symbol.for('dsh-chat-smooth.stream-patched.v1')
const STREAM_TRIM_YIELD = Symbol.for('dsh-lag-guard.patched.v1')
const STREAM_TRIM_LIGHT_GUARD = Symbol.for('dsh-light-guard.stream-patched.v1')
const STREAM_TRIM_MAX_MESSAGES = 100
const STREAM_TRIM_MIN_MESSAGES = 20
const STREAM_TRIM_MIN_TURNS = 1
const STREAM_TRIM_MAX_HEADER_TOOLS_CHARS = 120000
const STREAM_TRIM_MAX_TOOL_RESULT_CHARS = 49152
const STREAM_TRIM_MAX_TOOL_CALL_ARGS_CHARS = 16384

const streamTrimState = {
  status: 'idle', opens: 0, records: 0, clampedRequests: 0, messagesSavedCap: 0,
  toolsCharsDropped: 0, resultsTrimmed: 0, argsTrimmed: 0, trimmedChars: 0, lastOpenMs: 0,
}

function streamTrimStats() { return { ...streamTrimState } }

function streamTrimMeasureChars(value) {
  try { const text = JSON.stringify(value); return text ? text.length : 0 } catch { return 0 }
}

function streamTrimTrySet(target, key, value) {
  try { target[key] = value; return true } catch { return false }
}

function streamTrimClampRequest(request) {
  if (request === null || typeof request !== 'object') return request
  const max = STREAM_TRIM_MAX_MESSAGES
  const wanted = typeof request.maxMessages === 'number' ? request.maxMessages : max
  if (wanted > max) {
    streamTrimState.clampedRequests += 1
    streamTrimState.messagesSavedCap += (wanted - max)
  }
  const next = { ...request, maxMessages: Math.min(wanted, max) }
  if (request.turnWindow && typeof request.turnWindow === 'object') {
    next.turnWindow = { ...request.turnWindow, minMessages: Math.min(STREAM_TRIM_MIN_MESSAGES, next.maxMessages), minTurns: STREAM_TRIM_MIN_TURNS }
  }
  return next
}

function streamTrimElide(text, limit) {
  return text.slice(0, limit) + '\n… [dsh-chat-smooth] 已折叠 ' + (text.length - limit) + ' 字符（仅影响前端显示，原始日志与模型上下文未改动）'
}

function streamTrimSlimEvent(entry) {
  if (!entry || typeof entry !== 'object') return
  const ev = entry.event || entry
  if (!ev || typeof ev !== 'object') return

  if (ev.type === 'request/header' && ev.header && Array.isArray(ev.header.tools) && ev.header.tools.length > 0) {
    const chars = streamTrimMeasureChars(ev.header.tools)
    const toolCount = ev.header.tools.length
    if (chars > STREAM_TRIM_MAX_HEADER_TOOLS_CHARS && streamTrimTrySet(ev.header, 'tools', [])) {
      streamTrimTrySet(ev.header, 'toolsDropped', toolCount)
      streamTrimTrySet(ev.header, 'toolsChars', chars)
      streamTrimState.toolsCharsDropped += chars
    }
  }

  if (typeof ev.type === 'string' && ev.type.indexOf('tool') !== -1) {
    if (typeof ev.output === 'string' && ev.output.length > STREAM_TRIM_MAX_TOOL_RESULT_CHARS) {
      const originalLength = ev.output.length
      const next = streamTrimElide(ev.output, STREAM_TRIM_MAX_TOOL_RESULT_CHARS)
      if (streamTrimTrySet(ev, 'output', next)) {
        streamTrimState.trimmedChars += originalLength - STREAM_TRIM_MAX_TOOL_RESULT_CHARS
        streamTrimState.resultsTrimmed += 1
      }
    }
    if (typeof ev.content === 'string' && ev.content.length > STREAM_TRIM_MAX_TOOL_RESULT_CHARS) {
      const originalLength = ev.content.length
      const next = streamTrimElide(ev.content, STREAM_TRIM_MAX_TOOL_RESULT_CHARS)
      if (streamTrimTrySet(ev, 'content', next)) {
        streamTrimState.trimmedChars += originalLength - STREAM_TRIM_MAX_TOOL_RESULT_CHARS
        streamTrimState.resultsTrimmed += 1
      }
    }
  }

  if (typeof ev.arguments === 'string' && ev.arguments.length > STREAM_TRIM_MAX_TOOL_CALL_ARGS_CHARS) {
    const originalLength = ev.arguments.length
    const next = streamTrimElide(ev.arguments, STREAM_TRIM_MAX_TOOL_CALL_ARGS_CHARS)
    if (streamTrimTrySet(ev, 'arguments', next)) {
      streamTrimState.trimmedChars += originalLength - STREAM_TRIM_MAX_TOOL_CALL_ARGS_CHARS
      streamTrimState.argsTrimmed += 1
    }
  }
}

function streamTrimSlimRecords(records) {
  if (!Array.isArray(records)) return
  streamTrimState.records += records.length
  for (let i = 0; i < records.length; i += 1) streamTrimSlimEvent(records[i])
}

function createStreamTrim() {
  let controller
  try { controller = require('@deepseek-ai/dsh-api-session-controller') } catch {
    streamTrimState.status = 'unavailable'
    return () => {}
  }
  const Stream = controller && controller.SessionEventStream
  if (typeof Stream !== 'function' || !Stream.prototype) {
    streamTrimState.status = 'unavailable'
    return () => {}
  }
  const proto = Stream.prototype
  if (proto[STREAM_TRIM_YIELD] === true || proto[STREAM_TRIM_LIGHT_GUARD] === true) { streamTrimState.status = 'yielded'; return () => {} }
  if (proto[STREAM_TRIM_PATCHED] === true) { streamTrimState.status = 'installed'; return () => {} }

  const origFollow = proto.follow
  const origReadPage = proto.readPage
  const ownFollow = Object.prototype.hasOwnProperty.call(proto, 'follow')
  const ownReadPage = Object.prototype.hasOwnProperty.call(proto, 'readPage')
  const followDescriptor = ownFollow ? Object.getOwnPropertyDescriptor(proto, 'follow') : null
  const readPageDescriptor = ownReadPage ? Object.getOwnPropertyDescriptor(proto, 'readPage') : null
  let patchedFollow = null
  let patchedReadPage = null
  if (typeof origFollow === 'function') {
    patchedFollow = function dshChatSmoothFollow(request, signal) {
      const started = typeof performance !== 'undefined' ? performance.now() : Date.now()
      const source = origFollow.call(this, streamTrimClampRequest(request), signal)
      return (async function* () {
        for await (const frame of source) {
          if (frame && typeof frame === 'object') {
            if (frame.type === 'opened' && frame.page && typeof frame.page === 'object') {
              streamTrimSlimRecords(frame.page.records)
              streamTrimState.opens += 1
              const ended = typeof performance !== 'undefined' ? performance.now() : Date.now()
              streamTrimState.lastOpenMs = +(ended - started).toFixed(1)
            } else if (frame.type === 'entry' && frame.entry !== undefined) {
              streamTrimSlimRecords([frame.entry])
            }
          }
          yield frame
        }
      })()
    }
    proto.follow = patchedFollow
  }
  if (typeof origReadPage === 'function') {
    patchedReadPage = async function dshChatSmoothReadPage(request, throughSeq, signal) {
      const page = await origReadPage.call(this, streamTrimClampRequest(request), throughSeq, signal)
      if (page && typeof page === 'object') streamTrimSlimRecords(page.records)
      return page
    }
    proto.readPage = patchedReadPage
  }
  try { Object.defineProperty(proto, STREAM_TRIM_PATCHED, { value: true, enumerable: false, configurable: true }) } catch {}
  streamTrimState.status = 'installed'
  return () => {
    if (patchedFollow !== null && proto.follow === patchedFollow) {
      if (ownFollow && followDescriptor) Object.defineProperty(proto, 'follow', followDescriptor)
      else delete proto.follow
    }
    if (patchedReadPage !== null && proto.readPage === patchedReadPage) {
      if (ownReadPage && readPageDescriptor) Object.defineProperty(proto, 'readPage', readPageDescriptor)
      else delete proto.readPage
    }
    try { if (proto[STREAM_TRIM_PATCHED] === true) delete proto[STREAM_TRIM_PATCHED] } catch {}
    streamTrimState.status = 'idle'
  }
}
