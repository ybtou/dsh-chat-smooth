/**
 * One mutation observer and one size observer for every motion here.
 *
 * Each motion subscribes to a root it cares about; the bus keeps a single
 * MutationObserver per root and routes one batch to its subscribers, so four
 * features cost one observer rather than four. A batch heavier than
 * SYNC_BATCH_WEIGHT is delivered in 8 ms slices after the task that made it has
 * painted, so a large mount never runs every subscriber inside one frame.
 * Nodes marked QUIET carry this bundle's own probes and stand-ins and are
 * dropped before routing.
 */
const SYNC_BATCH_WEIGHT = 100
const DISPATCH_BUDGET_MS = 8

/** Per root: the observer, the subscriptions, and the pending delivery. */
const BUS_ROOTS = new Map()

function batchWeight(records) {
  let weight = 0
  for (const record of records) {
    weight += 1
    for (const node of record.addedNodes) {
      if (node instanceof Element) weight += 1 + Math.min(node.childElementCount, 128)
    }
  }
  return weight
}

/**
 * Whether a record is this bundle's own write.
 *
 * A text node's record names the text node, so the lookup starts from its
 * parent: a colour published inside a stand-in or a probe must not read as a
 * page change. A record that only added or removed quiet nodes is the bundle's
 * own too.
 *
 * The answer is cached per batch and per element: a summarisation writes
 * thousands of records, and walking each one's ancestors once per subscriber
 * turned one walk into five.
 */
function isQuietRecord(record, cache) {
  const target = record.target
  if (target instanceof Element || (target !== null && target.parentElement !== null)) {
    const element = target instanceof Element ? target : target.parentElement
    const known = cache.get(element)
    if (known !== undefined) return known
    const quiet = isQuiet(element)
    cache.set(element, quiet)
    return quiet
  }
  if (record.type !== 'childList') return false
  if (record.addedNodes.length === 0 && record.removedNodes.length === 0) return false
  for (const node of record.addedNodes) if (!isQuiet(node)) return false
  for (const node of record.removedNodes) if (!isQuiet(node)) return false
  return true
}

function selectRecords(subscription, records, cache) {
  const options = subscription.options
  // `attributeFilter` alone implies attributes, as MutationObserver has it: a
  // subscription that names the attribute it waits for must hear it.
  const wantsAttributes = options.attributes === true || options.attributeFilter !== undefined
  const selected = []
  for (const record of records) {
    if (record.type === 'childList') {
      if (options.childList !== true) continue
    } else if (record.type === 'characterData') {
      if (options.characterData !== true) continue
    } else if (!wantsAttributes) {
      continue
    } else if (options.attributeFilter !== undefined
      && !options.attributeFilter.includes(record.attributeName ?? '')) {
      continue
    }
    if (isQuietRecord(record, cache)) continue
    selected.push(record)
  }
  return selected
}

function dispatch(subscription, records) {
  const selected = selectRecords(subscription, records, quietCacheOf(records))
  if (selected.length === 0) return
  try {
    subscription.callback(selected)
  } catch (error) {
    reportError(error)
  }
}

/** One quiet cache per batch of records, shared by every subscriber that reads it. */
const quietCaches = new WeakMap()

function quietCacheOf(records) {
  let cache = quietCaches.get(records)
  if (cache === undefined) {
    cache = new Map()
    quietCaches.set(records, cache)
  }
  return cache
}

/**
 * The subscribers a heavy batch already delivered synchronously, by batch.
 *
 * A batch past the weight budget waits for the next task, and the page paints in
 * between. A subscriber whose write the same frame's paint depends on cannot wait
 * that long: the reveal has to put the new characters back to their faintest step
 * before the browser paints them at full strength, or the reader sees one frame
 * of solid text — the flash. Such a subscriber runs here, and the deferred pass
 * skips it.
 */
const batchDeliveredSync = new WeakMap()

/** Run the queued batches until this task's budget is spent, then wait for the next task. */
function drain(root) {
  const state = BUS_ROOTS.get(root)
  if (state === undefined) return
  state.timer = 0
  const started = performance.now()
  while (state.pending.length > 0) {
    const batch = state.pending.shift()
    const already = batchDeliveredSync.get(batch)
    for (const subscription of state.subscriptions.slice()) {
      if (already !== undefined && already.has(subscription)) continue
      dispatch(subscription, batch)
      // Selecting from a large batch costs time even when nothing is selected,
      // so the budget is read after every turn; what is left waits in order.
      if (performance.now() - started > DISPATCH_BUDGET_MS) break
    }
    if (performance.now() - started > DISPATCH_BUDGET_MS) break
  }
  if (state.pending.length === 0) return
  state.timer = window.setTimeout(() => drain(root), 0)
}

function deliver(root, records) {
  const state = BUS_ROOTS.get(root)
  if (state === undefined) return
  if (batchWeight(records) <= SYNC_BATCH_WEIGHT) {
    for (const subscription of state.subscriptions.slice()) dispatch(subscription, records)
    return
  }
  // A subscriber that must write before this frame paints runs now; everything
  // else waits for its slice.
  let already = null
  for (const subscription of state.subscriptions.slice()) {
    if (subscription.options.beforePaint !== true) continue
    dispatch(subscription, records)
    if (already === null) already = new Set()
    already.add(subscription)
  }
  if (already !== null) batchDeliveredSync.set(records, already)
  state.pending.push(records)
  if (state.timer !== 0) return
  state.timer = window.setTimeout(() => drain(root), 0)
}

/**
 * One observer per root, observing the union of what its subscribers ask for.
 *
 * A subscription's own selection is still applied per subscriber in
 * `selectRecords`; the union only decides what the browser reports at all, so a
 * later subscriber asking for an attribute the first one never named is heard
 * instead of silently receiving nothing.
 */
function observeUnion(state, root) {
  let childList = false
  let characterData = false
  let attributes = false
  let attributeOldValue = false
  let subtree = false
  let characterDataOldValue = false
  /** The attribute names every attribute-wanting subscriber named; null once one wants them all. */
  let filter = new Set()
  for (const subscription of state.subscriptions) {
    const options = subscription.options
    childList = childList || options.childList === true
    characterData = characterData || options.characterData === true
    const wantsAttributes = options.attributes === true || options.attributeFilter !== undefined
    if (wantsAttributes) {
      attributes = true
      if (options.attributeFilter === undefined) filter = null
      else if (filter !== null) for (const name of options.attributeFilter) filter.add(name)
    }
    attributeOldValue = attributeOldValue || options.attributeOldValue === true
    subtree = subtree || options.subtree === true
    characterDataOldValue = characterDataOldValue || options.characterDataOldValue === true
  }
  const observeOptions = { childList, characterData, attributes, subtree }
  if (attributeOldValue) observeOptions.attributeOldValue = true
  if (characterDataOldValue) observeOptions.characterDataOldValue = true
  // While every subscriber names the attributes it waits for, the browser is
  // asked for those alone: an unfiltered `attributes: true` would report every
  // attribute change on the page to a bus whose readers want one of them.
  if (attributes && filter !== null && filter.size > 0) observeOptions.attributeFilter = Array.from(filter)
  if (state.observer === null) {
    state.observer = new MutationObserver((records) => deliver(root, records))
  }
  // Re-observing replaces the configuration; the browser drops the records
  // queued under the old one, which is the right reading of a union that just
  // changed while nothing had been delivered yet.
  state.observer.observe(root, observeOptions)
}

/**
 * Watch one root.
 * @param root - the node whose subtree is observed.
 * @param options - MutationObserver options, plus `skipQuiet` (this bundle's default).
 * @param callback - receives the records this subscription asked for.
 * @returns the unsubscribe.
 */
function subscribeMutations(root, options, callback) {
  let state = BUS_ROOTS.get(root)
  if (state === undefined) {
    state = { observer: null, subscriptions: [], pending: [], timer: 0 }
    BUS_ROOTS.set(root, state)
  }
  const subscription = { options, callback }
  state.subscriptions.push(subscription)
  observeUnion(state, root)
  let stopped = false
  return () => {
    if (stopped) return
    stopped = true
    const at = state.subscriptions.indexOf(subscription)
    if (at >= 0) state.subscriptions.splice(at, 1)
    if (state.subscriptions.length > 0) return
    state.observer.disconnect()
    state.observer = null
    if (state.timer !== 0) window.clearTimeout(state.timer)
    state.timer = 0
    state.pending.length = 0
    BUS_ROOTS.delete(root)
  }
}

/**
 * Watch one element's box.
 *
 * `afterHost` makes the observer run after the host's own: ResizeObserver
 * callbacks run in creation order, and this bundle's growth reading has to run
 * after the host has already pinned the tail, inside the same frame and before
 * it paints.
 */
const SIZE_OBSERVERS = new Map()

function observeSize(element, callback, options) {
  const afterHost = options !== undefined && options.afterHost === true
  const key = afterHost ? 'afterHost' : 'plain'
  let entry = SIZE_OBSERVERS.get(key)
  if (entry === undefined) {
    entry = { observer: null, targets: new Map() }
    SIZE_OBSERVERS.set(key, entry)
  }
  const known = entry.targets.get(element)
  const subscribers = known ?? []
  subscribers.push(callback)
  entry.targets.set(element, subscribers)
  if (afterHost && known === undefined) {
    // Recreated for every new target, on purpose.
    //
    // ResizeObserver callbacks run in the order their observers were made. The
    // host makes its own when it mounts the column, and pins the tail from it;
    // this bundle has to run after that pin inside the same frame and before the
    // frame paints, or the growth it measures has not been scrolled for yet. A
    // subscription made at install time would run before the host's and see no
    // movement at all, and the correction would land a frame late — the content
    // would jump up with the pin and then be pushed back down and glided, which
    // is the down-then-up the reader sees.
    if (entry.observer !== null) entry.observer.disconnect()
    entry.observer = new ResizeObserver((records) => {
      for (const record of records) {
        const list = entry.targets.get(record.target)
        if (list === undefined) continue
        for (const listener of list.slice()) {
          try { listener([record]) } catch (error) { reportError(error) }
        }
      }
    })
    for (const target of entry.targets.keys()) entry.observer.observe(target)
    return () => releaseSizeSubscription(entry, element, callback)
  }
  if (entry.observer === null) {
    entry.observer = new ResizeObserver((records) => {
      for (const record of records) {
        const list = entry.targets.get(record.target)
        if (list === undefined) continue
        for (const listener of list.slice()) {
          try { listener([record]) } catch (error) { reportError(error) }
        }
      }
    })
  }
  entry.observer.observe(element)
  return () => releaseSizeSubscription(entry, element, callback)
}

function releaseSizeSubscription(entry, element, callback) {
  const list = entry.targets.get(element)
  if (list === undefined) return
  const at = list.indexOf(callback)
  if (at >= 0) list.splice(at, 1)
  if (list.length > 0) return
  entry.targets.delete(element)
  if (entry.observer !== null) entry.observer.unobserve(element)
  if (entry.targets.size > 0) return
  if (entry.observer !== null) entry.observer.disconnect()
  entry.observer = null
}
