/**
 * Opt-in real-browser probe (Edge/Chrome headless via CDP, no external packages).
 * Loads client.js into a realistic DSH conversation DOM with a long history and
 * streams mixed prose, inline markdown, syntax-highlighted code and a table.
 * Reports rAF frame-time percentiles, long tasks and CDP rendering durations.
 *
 * Usage: node scripts/probe-browser-reveal.mjs [baselineClientJs]
 */
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve, dirname } from 'node:path'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const candidates = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
].filter(Boolean)
const exe = candidates.find((p) => existsSync(p))
if (!exe) { console.log('skip: no Chrome/Edge found'); process.exit(0) }

const currentJs = await readFile(resolve(here, '..', 'client.js'), 'utf8')
const baselineArg = process.argv[2]
const baselineJs = baselineArg ? await readFile(baselineArg, 'utf8') : null

function htmlFor() {
  // Page script avoids backticks and template placeholders for easy embedding.
  const pageScript = [
    "window.__RESULT__ = null;",
    "window.__ERRORS__ = [];",
    "window.addEventListener('error', (e) => window.__ERRORS__.push(String(e.message)));",
    "window.__ModuleLoader__ = { load(spec) { window.__SPEC__ = spec } };",
    "window.runProbe = async function(jsText, label) {",
    "  document.body.setAttribute('data-dsh-motion-smooth', '');",
    "  const col = document.getElementById('col');",
    "  const scroller = document.getElementById('scroller');",
    "  // Fresh streaming container per run.",
    "  document.querySelectorAll('.probe-live').forEach((n) => n.remove());",
    "  window.getSelection().removeAllRanges();",
    "  for (const key of Array.from(CSS.highlights.keys())) CSS.highlights.delete(key);",
    "  eval(jsText);",
    "  const requireStub = (name) => ({",
    "    createElement: (type, props, ...children) => ({ type, props, children }),",
    "    useState: (v) => [v, () => {}], useEffect: () => {}, useRef: () => ({ current: null }), useLayoutEffect: () => {},",
    "  });",
    "  const mod = window.__SPEC__.factory(requireStub);",
    "  const ctx = {",
    "    locale: { getLocale: () => ({ active: 'zh' }) },",
    "    slots: { inject: (k, fn) => { fn(); return () => {} }, register: () => () => {} },",
    "    effect: () => {}, on: () => {},",
    "  };",
    "  let teardown = null;",
    "  try { teardown = mod.apply(ctx) } catch (e) { window.__ERRORS__.push('apply: ' + e.stack) }",
    "",
    "  const live = document.createElement('div');",
    "  live.className = 'probe-live';",
    "  live.setAttribute('data-chat-flow-kind', 'assistant');",
    "  live.setAttribute('data-streaming', '');",
    "  live.style.cssText = 'font:14px/1.6 sans-serif;padding:12px 20px;';",
    "  col.appendChild(live);",
    "",
    "  const longTasks = [];",
    "  let longObs = null;",
    "  try { longObs = new PerformanceObserver((l) => { for (const e of l.getEntries()) longTasks.push(e.duration) }); longObs.observe({ entryTypes: ['longtask'] }) } catch {}",
    "  let highlightAdds = 0, highlightClears = 0;",
    "  const origAdd = Highlight.prototype.add, origClear = Highlight.prototype.clear;",
    "  Highlight.prototype.add = function(r) { highlightAdds += 1; return origAdd.call(this, r) };",
    "  Highlight.prototype.clear = function() { highlightClears += 1; return origClear.call(this) };",
    "  const rafTimes = [];",
    "  let rafId = 0, prevT = 0, running = true;",
    "  let maxTotalRanges = 0, maxStepRanges = 0, maxPendingRanges = 0, peakRangeFrameMs = 0;",
    "  const rafLoop = (t) => {",
    "    if (!running) return;",
    "    const s0 = performance.now();",
    "    let total = 0, steps = 0, pending = 0;",
    "    for (const [k, h] of CSS.highlights.entries()) { if (k.indexOf('dsh-motion-reveal') === 0) { total += h.size; if (k === 'dsh-motion-reveal-pending') pending = h.size; else steps += h.size } }",
    "    const dt = performance.now() - s0;",
    "    if (dt > peakRangeFrameMs) peakRangeFrameMs = dt;",
    "    if (total > maxTotalRanges) maxTotalRanges = total;",
    "    if (steps > maxStepRanges) maxStepRanges = steps;",
    "    if (pending > maxPendingRanges) maxPendingRanges = pending;",
    "    if (prevT) rafTimes.push(t - prevT); prevT = t; rafId = requestAnimationFrame(rafLoop);",
    "  };",
    "  rafId = requestAnimationFrame(rafLoop);",
    "  // Seeded PRNG so both runs feed identical bytes at identical wall times.",
    "  let seed = 1234567;",
    "  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 };",
    "  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));",
    "",
    "  const colors = ['rgb(30,100,200)', 'rgb(180,50,60)', 'rgb(40,140,70)', 'rgb(150,90,20)', 'rgb(120,50,180)', 'rgb(60,60,60)', 'rgb(20,130,130)', 'rgb(200,120,30)'];",
    "  let p = document.createElement('p'); live.appendChild(p);",
    "  let tailNode = document.createTextNode(''); p.appendChild(tailNode);",
    "  const pre = document.createElement('pre'); pre.style.cssText = 'margin:8px 0;padding:8px;background:rgba(127,127,127,0.08);font:12px/1.45 monospace;white-space:pre;';",
    "  const code = document.createElement('code'); pre.appendChild(code); live.appendChild(pre);",
    "  let codeText = '';",
    "  let tokenizeEvery = 0;",
    "",
    "  const tokens = ['这是一段流式回答的正文内容，用来测试长文本下的淡入表现。', '其中包含**加粗术语**与', '行内代码片段', '以及普通说明文字。'];",
    "  const codeLines = [",
    "    'export async function computeMetrics(sessionId, options) {',",
    "      'const result = await api.fetch(sessionId, { signal: options.signal, retries: 3 });',",
    "      'for (const item of result.items) { total += item.weight * factor; }',",
    "    '}',",
    "  ];",
    "",
    "  const startWall = performance.now();",
    "  let tick = 0;",
    "  let phaseTimer = 0;",
    "  // Phase A (0-3500ms): mixed prose + inline code/bold + streaming code lines with recoloring",
    "  while (performance.now() - startWall < 3500) {",
    "    const el = performance.now() - startWall;",
    "    if (tick % 14 === 0) {",
    "      // append inline element (strong or code) at tail",
    "      const tag = tick % 28 === 0 ? 'strong' : 'code';",
    "      const inline = document.createElement(tag);",
    "      inline.textContent = '术语' + tick;",
    "      if (tag === 'code') inline.style.fontFamily = 'monospace';",
    "      p.appendChild(inline);",
    "      tailNode = document.createTextNode(''); p.appendChild(tailNode);",
    "    }",
    "    if (tick % 9 === 5) {",
    "      // new paragraph every 9 ticks (once ~150 chars)",
    "      p = document.createElement('p'); p.style.margin = '6px 0'; live.appendChild(p);",
    "      tailNode = document.createTextNode(''); p.appendChild(tailNode);",
    "    } else {",
    "      tailNode.data += tokens[Math.floor(rand() * tokens.length)].slice(0, 6);",
    "    }",
    "    // Stream code into current code text and periodically syntax-recolor it",
    "    codeText += codeLines[tick % 4].slice(0, 9);",
    "    tokenizeEvery += 1;",
    "    if (tokenizeEvery >= 3) {",
    "      tokenizeEvery = 0;",
    "      // Rebuild code as token spans with syntax colors (simulate highlighter split).",
    "      code.textContent = '';",
    "      const parts = codeText.split(/(\\s+|[{}();=+.,])/);",
    "      for (let i = 0; i < parts.length; i += 1) {",
    "        if (!parts[i]) continue;",
    "        if (/^\\s+$/.test(parts[i])) { code.appendChild(document.createTextNode(parts[i])); continue }",
    "        const s = document.createElement('span');",
    "        s.style.color = colors[(i + tick) % colors.length];",
    "        s.textContent = parts[i];",
    "        code.appendChild(s);",
    "      }",
    "      // Let codeText keep growing so the code block accumulates thousands of syntax spans.",
    "    } else if (!code.firstChild) {",
    "      code.appendChild(document.createTextNode(codeText));",
    "    } else {",
    "      const last = code.lastChild;",
    "      if (last.nodeType === 3) last.data += codeLines[tick % 4].slice(0, 9);",
    "    }",
    "    scroller.scrollTop = scroller.scrollHeight;",
    "    tick += 1;",
    "    await sleep(28);",
    "  }",
    "  // Phase B (3500-5200ms): mount a 50-row table all at once while prose continues",
    "  const table = document.createElement('table');",
    "  for (let r = 0; r < 50; r += 1) {",
    "    const tr = document.createElement('tr');",
    "    for (let c = 0; c < 4; c += 1) { const td = document.createElement('td'); td.textContent = '单元格' + r + '-' + c + ' 内容'; tr.appendChild(td) }",
    "    table.appendChild(tr);",
    "  }",
    "  live.appendChild(table);",
    "  p = document.createElement('p'); live.appendChild(p); tailNode = document.createTextNode(''); p.appendChild(tailNode);",
    "  const burstStart = performance.now();",
    "  while (performance.now() - burstStart < 1800) {",
    "    tailNode.data += '表格之后的连续说明文字，继续追赶队列。'.slice(0, 4);",
    "    scroller.scrollTop = scroller.scrollHeight;",
    "    await sleep(30);",
    "  }",
    "  // Drain tail for up to 1.5s",
    "  await sleep(1500);",
    "  running = false;",
    "  Highlight.prototype.add = origAdd; Highlight.prototype.clear = origClear;",
    "  cancelAnimationFrame(rafId);",
    "  if (longObs) longObs.disconnect();",
    "  const sorted = rafTimes.slice().sort((a, b) => a - b);",
    "  const pct = (q) => sorted.length ? Number(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))].toFixed(2)) : 0;",
    "  const wallSec = (performance.now() - startWall) / 1000;",
    "  const rangesByHighlight = {};",
    "  let totalRanges = 0;",
    "  for (const [k, h] of CSS.highlights.entries()) { if (k.startsWith('dsh-motion')) { rangesByHighlight[k] = h.size; totalRanges += h.size } }",
    "  const colorSheet = document.querySelector('[data-dsh-motion-reveal-colors]');",
    "  const res = {",
    "    label,",
    "    wallSec: Number(wallSec.toFixed(2)),",
    "    frames: rafTimes.length,",
    "    fps: Number((rafTimes.length / wallSec).toFixed(1)),",
    "    p50: pct(0.5), p95: pct(0.95), p99: pct(0.99), maxFrameMs: Number((sorted[sorted.length - 1] || 0).toFixed(1)),",
    "    framesOver20ms: rafTimes.filter((x) => x > 20).length,",
    "    framesOver33ms: rafTimes.filter((x) => x > 33).length,",
    "    longTasksCount: longTasks.length, longTaskMs: Number(longTasks.reduce((a, b) => a + b, 0).toFixed(1)),",
    "    totalRevealRangesAtEnd: totalRanges, maxTotalRanges, maxStepRanges, maxPendingRanges, highlightAdds, highlightClears,",
    "    activeRevealHighlights: Object.keys(rangesByHighlight).length,",
    "    colorSheetRules: colorSheet && colorSheet.sheet ? colorSheet.sheet.cssRules.length : -1,",
    "    textNodes: (() => { let n = 0, w = document.createTreeWalker(live, NodeFilter.SHOW_TEXT); while (w.nextNode()) n++; return n })(),",
    "    errors: window.__ERRORS__.slice(),",
    "  };",
    "  if (teardown) { try { teardown() } catch (e) {} }",
    "  return res;",
    "};",
  ].join("\n")

  // Long historical transcript so DOM depth, style matching and text nodes are realistic.
  let historyHtml = ""
  let h = 0
  for (let m = 0; m < 18; m += 1) {
    h += 1
    historyHtml += '<div data-chat-flow-kind="assistant" style="font:14px/1.6 sans-serif;padding:8px 20px">'
    for (let p = 0; p < 6; p += 1) {
      historyHtml += '<p>历史回答第' + m + '段：模型生成的正文内容与<strong>加粗重点</strong>以及<code style="font-family:monospace">inline_code_' + p + '</code>混排，用来模拟长会话下的文本节点规模。</p>'
    }
    historyHtml += '<pre style="font:12px/1.45 monospace;background:rgba(120,120,120,0.08);padding:8px"><code>'
    for (let l = 0; l < 30; l += 1) {
      for (let t = 0; t < 6; t += 1) {
        historyHtml += '<span style="color:' + ['#2563eb', '#dc2626', '#16a34a', '#9333ea', '#d97706', '#444'][t] + '">token_' + (l * 6 + t) + ' </span>'
      }
      historyHtml += '\n'
    }
    historyHtml += '</code></pre></div>'
  }

  return '<!doctype html><html><head><meta charset="utf-8"><title>reveal-probe</title></head>' +
    '<body style="margin:0;background:#fff;color:#222" data-conversation-session="s1">' +
    '<div id="scroller" data-conversation-scroll style="height:760px;overflow-y:auto"><div id="col" data-chat-flow>' +
    historyHtml +
    '</div></div>' +
    '<script>' + pageScript + '</script></body></html>'
}

const html = htmlFor()

const server = createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
  res.end(html)
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const port = server.address().port

const profileDir = await mkdtemp(join(tmpdir(), 'dsh-edge-probe-'))
const proc = spawn(exe, [
  '--headless=new',
  '--remote-debugging-port=0',
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-background-timer-throttling',
  '--disable-renderer-backgrounding',
  '--disable-backgrounding-occluded-windows',
  '--window-size=1100,860',
  '--user-data-dir=' + profileDir,
  'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe'] })

const wsUrl = await new Promise((resolveP, rejectP) => {
  let buf = ''
  const timer = setTimeout(() => rejectP(new Error('timed out waiting for DevTools ws')), 20000)
  proc.stderr.on('data', (chunk) => {
    buf += chunk.toString()
    const m = /DevTools listening on (ws:\/\/[^\s]+)/.exec(buf)
    if (m) { clearTimeout(timer); resolveP(m[1]) }
  })
  proc.on('exit', (code) => { clearTimeout(timer); rejectP(new Error('browser exited early: ' + code)) })
})

const u = new URL(wsUrl)
const targets = await (await fetch('http://127.0.0.1:' + u.port + '/json')).json()
const pageTarget = targets.find((t) => t.type === 'page')
const ws = new WebSocket(pageTarget.webSocketDebuggerUrl)
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j })

let seq = 1
const pending = new Map()
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data)
  if (msg.id && pending.has(msg.id)) {
    const { res, rej } = pending.get(msg.id)
    pending.delete(msg.id)
    if (msg.error) rej(new Error(JSON.stringify(msg.error)))
    else res(msg.result)
  }
}
const send = (method, params = {}) => new Promise((res, rej) => {
  const id = seq++
  pending.set(id, { res, rej })
  ws.send(JSON.stringify({ id, method, params }))
})

try {
  await send('Page.enable')
  await send('Runtime.enable')
  await send('Performance.enable')
  await send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/' })
  await new Promise((r) => setTimeout(r, 1500))

  const metricsOf = (r) => Object.fromEntries(r.metrics.map((m) => [m.name, m.value]))
  const cpuRate = Number(process.env.CPU_RATE || '1')
  const runOne = async (jsText, label) => {
    await send('Emulation.setCPUThrottlingRate', { rate: cpuRate })
    // Reload fresh page state so no leftover listeners/highlights from previous run affect it.
    await send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/' })
    await new Promise((r) => setTimeout(r, 1200))
    await send('Performance.enable')
    const before = metricsOf(await send('Performance.getMetrics'))
    const evalP = send('Runtime.evaluate', {
      expression: 'window.runProbe(' + JSON.stringify(jsText) + ', ' + JSON.stringify(label) + ')',
      awaitPromise: true,
      returnByValue: true,
    })
    const [out, after] = await Promise.all([evalP, (async () => {
      // Wait until result promise resolves via race below; poll metrics once done is impossible concurrently
      // without racing, so return placeholder and fetch metrics right after eval resolves.
      return null
    })()])
    void after
    const afterM = metricsOf(await send('Performance.getMetrics'))
    const r = out.result?.value
    if (!r) throw new Error(label + ' failed: ' + JSON.stringify(out).slice(0, 500))
    r.renderMetrics = {
      taskMs: Math.round(((afterM.TaskDuration || 0) - (before.TaskDuration || 0)) * 1000),
      scriptMs: Math.round(((afterM.ScriptDuration || 0) - (before.ScriptDuration || 0)) * 1000),
      layoutMs: Math.round(((afterM.LayoutDuration || 0) - (before.LayoutDuration || 0)) * 1000),
      recalcStyleMs: Math.round(((afterM.RecalcStyleDuration || 0) - (before.RecalcStyleDuration || 0)) * 1000),
    }
    return r
  }

  if (baselineJs) console.log('BASELINE:', JSON.stringify(await runOne(baselineJs, 'baseline'), null, 2))
  const cur1 = await runOne(currentJs, 'current')
  const cur2 = await runOne(currentJs, 'current-repeat')
  console.log('CURRENT:', JSON.stringify(cur1, null, 2))
  console.log('CURRENT_REPEAT:', JSON.stringify(cur2, null, 2))
} finally {
  try { ws.close() } catch {}
  try { proc.kill() } catch {}
  server.close()
  await new Promise((r) => setTimeout(r, 400))
  try { await rm(profileDir, { recursive: true, force: true }) } catch {}
}
