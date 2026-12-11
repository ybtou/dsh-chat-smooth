/** Safe `closest` for event/walk targets; non-Element targets return null. */
export function closestFrom<E extends Element = HTMLElement>(node: EventTarget | null | undefined, selector: string): E | null {
  if (node === null || node === undefined || typeof (node as Partial<Element>).closest !== 'function') return null
  return (node as Element).closest<E>(selector)
}


/** Make one element with a class and optional words, which is most of what this plugin builds. */
export function buildElement<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag)
  element.className = className
  if (text !== undefined) element.textContent = text
  return element
}

/**
 * Mark one element so a later pass can release it, and report whether the mark
 * moved. The follow and wait features use this to own a host node for a frame
 * without re-querying it.
 */
export function createStamp<E extends Element>(name: string) {
  let current: E | null = null
  return {
    mark(element: E) {
      if (current === element) return false
      current?.removeAttribute(name)
      element.setAttribute(name, '')
      current = element
      return true
    },
    release() {
      if (current === null) return
      current.removeAttribute(name)
      current = null
    },
    get current() { return current },
  }
}

/** Write text into an element's lone text node in place, avoiding a structural change. */
export function writeTextInPlace(element: Element, text: string) {
  const node = element.firstChild
  if (node instanceof Text && node.nextSibling === null) {
    if (node.data !== text) node.data = text
    return
  }
  element.textContent = text
}

/** Write an attribute only when it would change: a no-op write still costs a style pass. */
export function setAttributeIfChanged(element: Element, name: string, value: string) {
  if (element.getAttribute(name) !== value) element.setAttribute(name, value)
}

/** What the page renders: no `display: none` above it and no row content-visibility skips. */
const RENDERED = { contentVisibilityAuto: true }

/**
 * Whether the page renders this element now. A skipped or undisplayed subtree
 * runs none of its CSS animations, and a style or layout read inside it lays
 * that subtree out on its own every time it is read.
 */
export function rendered(element: Element): boolean {
  return element.checkVisibility(RENDERED)
}
