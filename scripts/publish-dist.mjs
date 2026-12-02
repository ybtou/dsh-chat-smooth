/**
 * Cuts the `dist` branch: the package exactly as it is installed, without the
 * sources that build it. The install then runs no build script, so a profile
 * needs no `allowBuilds` entry for it. Run after `npm run build`.
 */

import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const stage = join(root, '.debug', 'dist-branch')
const index = join(root, '.debug', 'dist-branch.index')

/** Everything an install reads at runtime, and nothing a build produces it from. */
const SHIPPED = [
  'lib',
  'cordis.patch.yml',
  'icon.svg',
  'locale',
  'docs',
  'README.md',
  'README.zh.md',
  'CHANGELOG.md',
  'CHANGELOG.zh.md',
  'LICENSE',
  'NOTICE.md',
]

rmSync(stage, { recursive: true, force: true })
rmSync(index, { force: true })
mkdirSync(stage, { recursive: true })
for (const entry of SHIPPED) cpSync(join(root, entry), join(stage, entry), { recursive: true })

const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
delete manifest.scripts
delete manifest.devDependencies
writeFileSync(join(stage, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`)

const staged = (args) => execFileSync('git', ['--git-dir', join(root, '.git'), '--work-tree', stage, ...args], { cwd: stage, env: { ...process.env, GIT_INDEX_FILE: index }, encoding: 'utf8' }).trim()

staged(['add', '--all'])
const tree = staged(['write-tree'])
let parent = null
try {
  parent = execFileSync('git', ['rev-parse', '--verify', 'refs/heads/dist'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
} catch {
  parent = null
}
const commit = staged(['commit-tree', tree, ...(parent === null ? [] : ['-p', parent]), '-m', `chore: ${manifest.version} 的构建产物`])
execFileSync('git', ['update-ref', 'refs/heads/dist', commit], { cwd: root })
process.stdout.write(`${JSON.stringify({ version: manifest.version, commit, parent })}\n`)