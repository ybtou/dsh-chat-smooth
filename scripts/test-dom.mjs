/**
 * Runs the DOM cases in `test/dom/reveal.html` in a real Chromium and reports them:
 * the index the reveal engine keeps has to match a full walk of the same container,
 * which needs a live document (`isConnected`, `compareDocumentPosition`, text nodes).
 *
 * `node --test` cannot host these, so this is a second, optional command:
 * `npm run test:dom`. It needs Microsoft Edge or Chrome; the path can be given in
 * `EDGE_PATH`. Every other rule of the suite holds here too: no fixtures in the
 * repo, a throwaway profile, and the browser closed on the way out.
 */
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import * as esbuild from 'esbuild'

const here = fileURLToPath(new URL('../test/dom/', import.meta.url))
const pagePath = join(here, 'reveal.html')
const bundlePath = join(here, 'reveal.js')
const PORT = Number(process.env.DOM_TEST_PORT ?? 9450)
const BROWSERS = [
  process.env.EDGE_PATH,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
]

/** The first browser this machine actually has. */
function findBrowser() {
  for (const candidate of BROWSERS) {
    if (typeof candidate === 'string' && candidate !== '' && existsSync(candidate)) return candidate
  }
  return null
}

/** The page target the run opened, once the browser has published it. */
async function findTarget() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${PORT}/json/list`)
      const targets = await response.json()
      const page = targets.find(target => target.type === 'page' && String(target.url).endsWith('reveal.html'))
      if (page !== undefined) return page
    } catch {
      // The browser is still starting: the port is not open yet.
    }
    await new Promise(resolve => setTimeout(resolve, 250))
  }
  return null
}

/** One `Runtime.evaluate` over the page's own socket; the protocol is small enough to speak directly. */
function evaluate(webSocketUrl, expression) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(webSocketUrl)
    const timer = setTimeout(() => {
      socket.close()
      reject(new Error('the page did not answer within 20s'))
    }, 20000)
    socket.addEventListener('open', () => {
      socket.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, returnByValue: true, awaitPromise: true } }))
    })
    socket.addEventListener('message', event => {
      const message = JSON.parse(String(event.data))
      if (message.id !== 1) return
      clearTimeout(timer)
      socket.close()
      if (message.error !== undefined) {
        reject(new Error(message.error.message ?? 'Runtime.evaluate failed'))
        return
      }
      resolve(message.result?.result?.value)
    })
    socket.addEventListener('error', () => {
      clearTimeout(timer)
      reject(new Error('the page socket failed'))
    })
  })
}

async function main() {
  const browser = findBrowser()
  if (browser === null) {
    console.error('test:dom needs Microsoft Edge or Chrome; set EDGE_PATH to the executable')
    process.exitCode = 1
    return
  }

  await esbuild.build({
    entryPoints: [join(here, 'entry.ts')],
    bundle: true,
    format: 'iife',
    globalName: 'Verify',
    outfile: bundlePath,
    logLevel: 'warning',
  })

  const profile = await mkdtemp(join(tmpdir(), 'dsh-chat-smooth-dom-'))
  const child = spawn(browser, [
    '--headless=new',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--no-default-browser-check',
    pathToFileURL(pagePath).href,
  ], { stdio: 'ignore' })

  try {
    const target = await findTarget()
    if (target === null) throw new Error(`no page target on port ${PORT}: the browser did not open the page`)
    // The cases run as the page parses, so the result is there by the time the target is published.
    let result
    for (let attempt = 0; attempt < 20 && result === undefined; attempt += 1) {
      result = await evaluate(target.webSocketDebuggerUrl, 'JSON.stringify(window.__result)')
      if (result === undefined) await new Promise(resolve => setTimeout(resolve, 150))
    }
    if (result === undefined) throw new Error('the page published no result: a case threw before the end')
    const report = JSON.parse(String(result))
    for (const item of report.cases) {
      console.log(`${item.ok ? '✔' : '✖'} ${item.name}${item.ok ? '' : `  ${item.detail}`}`)
    }
    console.log(`\n${report.total - report.failed}/${report.total} cases passed`)
    if (report.failed > 0) process.exitCode = 1
  } catch (error) {
    console.error(`${error instanceof Error ? error.message : String(error)}`)
    process.exitCode = 1
  } finally {
    child.kill()
    await rm(profile, { recursive: true, force: true }).catch(() => {})
  }
}

await main()
