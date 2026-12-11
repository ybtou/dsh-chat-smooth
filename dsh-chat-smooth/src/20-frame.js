/**
 * One read → scroll → write frame for every motion this bundle draws.
 *
 * The scroll phase sits between the other two on purpose: the read phase has
 * just paid for layout, so a scroll written there costs nothing more, and the
 * write phase's own invalidating writes cannot make it stale. A task that
 * throws is isolated and the frame carries the rest; a request made during a
 * frame waits for the next one.
 */
const FRAME_TASKS = []
const FRAME_LIVE = new Set()
let frameHandle = 0

function runFrame(now) {
  frameHandle = 0
  const tasks = FRAME_TASKS.splice(0, FRAME_TASKS.length)
  for (const task of tasks) {
    if (task.read === undefined || !FRAME_LIVE.has(task)) continue
    try { task.read(now) } catch (error) { reportError(error) }
  }
  for (const task of tasks) {
    if (task.scroll === undefined || !FRAME_LIVE.has(task)) continue
    try { task.scroll(now) } catch (error) { reportError(error) }
  }
  for (const task of tasks) {
    if (!FRAME_LIVE.has(task)) continue
    FRAME_LIVE.delete(task)
    if (task.write === undefined) continue
    try { task.write(now) } catch (error) { reportError(error) }
  }
}

/**
 * Queue a task for the next frame.
 * @returns the cancellation, which also skips the remaining phases of a task
 *     that is already running.
 */
function requestFrame(task) {
  if (FRAME_LIVE.has(task)) throw new Error('frame: this task is already requested')
  FRAME_LIVE.add(task)
  FRAME_TASKS.push(task)
  if (frameHandle === 0) frameHandle = requestAnimationFrame(runFrame)
  return () => {
    FRAME_LIVE.delete(task)
    const at = FRAME_TASKS.indexOf(task)
    if (at !== -1) FRAME_TASKS.splice(at, 1)
    if (FRAME_TASKS.length === 0 && frameHandle !== 0) {
      cancelAnimationFrame(frameHandle)
      frameHandle = 0
    }
  }
}
