/**
 * Dense streamed growth drops the whole-column glide until delivery slows (D116).
 * The pure stream-arrival module is transpiled with the package's own esbuild
 * and checked against the upstream Claude-style logic cases.
 */
import { build } from 'esbuild'
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const source = await readFile(resolve(here, '..', 'vendor', 'src', 'features', 'chat-follow', 'stream-arrival.ts'), 'utf8')
const built = await build({ stdin: { contents: source, loader: 'ts' }, bundle: true, format: 'esm', write: false })
const { initialStreamArrival, nextStreamArrival } = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text).toString('base64'))

let failures = 0
function report(label, ok, detail) {
  if (!ok) failures += 1
  console.log((ok ? 'ok   ' : 'FAIL ') + label + (detail === undefined ? '' : ' :: ' + detail))
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const denseAt = (gapMs) => nextStreamArrival(nextStreamArrival(initialStreamArrival, gapMs), gapMs)
const expectState = (label, got, want) => report(label, same(got, want), JSON.stringify(got))

expectState('slow arrivals leave the stream calm (41ms)', nextStreamArrival(initialStreamArrival, 41), { every: 41, fastGrowths: 0, slowGrowths: 0, dense: false })
expectState('slow arrivals leave the stream calm (60ms)', nextStreamArrival(initialStreamArrival, 60), { every: 60, fastGrowths: 0, slowGrowths: 0, dense: false })
const first = nextStreamArrival(initialStreamArrival, 25)
expectState('one tight gap remains a burst', first, { every: 25, fastGrowths: 1, slowGrowths: 0, dense: false })
expectState('a second dense gap confirms the stream', nextStreamArrival(first, 16), { every: 16, fastGrowths: 0, slowGrowths: 0, dense: true })
report('a 40ms gap counts as dense', denseAt(40).dense === true)
expectState('one slow frame does not restart dense animations', nextStreamArrival(denseAt(25), 40), { every: 31, fastGrowths: 0, slowGrowths: 0, dense: true })
const stalled = nextStreamArrival(denseAt(25), 80)
expectState('one long stalled frame stays dense', stalled, { every: 47, fastGrowths: 0, slowGrowths: 1, dense: true })
expectState('a fast frame after a stall keeps dense', nextStreamArrival(stalled, 16), { every: 16, fastGrowths: 0, slowGrowths: 0, dense: true })
const slower = nextStreamArrival(denseAt(12), 60)
expectState('one slower gap keeps dense', slower, { every: 31.2, fastGrowths: 0, slowGrowths: 1, dense: true })
expectState('sustained slower output recovers the glide', nextStreamArrival(slower, 60), { every: 42.72, fastGrowths: 0, slowGrowths: 0, dense: false })
const resumed = nextStreamArrival(denseAt(12), 100)
expectState('a pause clears dense delivery at once', resumed, { every: 47.2, fastGrowths: 0, slowGrowths: 0, dense: false })
const burst = nextStreamArrival(resumed, 16)
report('a tight gap after a pause stays a burst', burst.fastGrowths === 1 && burst.dense === false, JSON.stringify(burst))

console.log(failures === 0 ? 'stream arrival checks passed' : failures + ' check(s) failed')
process.exit(failures === 0 ? 0 : 1)
