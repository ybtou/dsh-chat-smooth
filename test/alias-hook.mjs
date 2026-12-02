/**
 * Resolves the source aliases for `node --test`: `@dsh-chat-smooth/engine/x` and
 * `@dsh-chat-smooth/contracts/x` mean `src/engine/x.ts` and `src/contracts/x.ts`,
 * the same mapping `scripts/build.mjs` gives esbuild.
 */
import { registerHooks } from 'node:module'

const sourceRoot = new URL('../src/', import.meta.url)
const ALIAS = /^@dsh-chat-smooth\/(.+)$/

registerHooks({
  resolve(specifier, context, nextResolve) {
    const match = ALIAS.exec(specifier)
    if (match === null) return nextResolve(specifier, context)
    return nextResolve(new URL(`${match[1]}.ts`, sourceRoot).href, context)
  },
})
