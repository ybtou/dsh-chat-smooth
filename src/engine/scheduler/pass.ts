import { findConversationScroller } from '../host'
import { reportFeatureFailure } from './types'
import type { FeatureHandle } from './types'

/**
 * One feature's phase in one pass, and the failures that switch it off. A
 * feature that keeps throwing in the same phase is retired rather than retried
 * forever, and read and write phases keep separate counters so a succeeding
 * write does not zero a failing read (D12).
 */

/** Failed passes in a row after which one of a feature's hooks is switched off. */
const FAILURE_LIMIT = 3

export interface PassDeps<Name extends string> {
  features: readonly Name[]
  handleOf(name: Name): FeatureHandle | undefined
  retire(name: Name): void
}

export function createPasses<Name extends string>(deps: PassDeps<Name>) {
  /** Sync failures in a row, per feature. */
  const syncFailures: Record<string, number> = {}
  /** Measure failures in a row, per feature: a read that keeps throwing does not ride on a write that succeeds. */
  const measureFailures: Record<string, number> = {}

  function runPhase(name: Name, hook: 'sync' | 'measure', counters: Record<string, number>) {
    const feature = deps.handleOf(name)
    const call = feature?.[hook]
    if (!feature || typeof call !== 'function') return
    const failures = counters[name] || 0
    if (failures >= FAILURE_LIMIT) return
    try {
      call.call(feature)
      counters[name] = 0
    } catch (error) {
      counters[name] = failures + 1
      if (failures + 1 < FAILURE_LIMIT) return
      reportFeatureFailure(name, error)
      deps.retire(name)
    }
  }

  return {
    runSync(name: Name) {
      runPhase(name, 'sync', syncFailures)
    },
    runMeasure(name: Name) {
      runPhase(name, 'measure', measureFailures)
    },
  }
}

/**
 * Whether every record of the batch lies inside the conversation column.
 * A removal's target is the parent it left, which is still the column's
 * node, so removed nodes are read off the target alone. An added node is a
 * child of its record's target, so the target being inside puts it inside too.
 */
export function contentOnlyOf(records: MutationRecord[]) {
  const column = findConversationScroller()
  if (column === null) return false
  for (const record of records) {
    if (!column.contains(record.target)) return false
  }
  return true
}
