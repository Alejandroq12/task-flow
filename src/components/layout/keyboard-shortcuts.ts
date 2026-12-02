/** Whether a key press is text entry (a field, select or editable region). */
export function isTypingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || target.closest('input, textarea, select') !== null)
  )
}

/**
 * Whether `target` is inside the panel an expanded trigger controls, such as a
 * filter chip's options, where letters drive type-ahead. A letter that matches
 * no option is left unhandled there and must not also act on the page. Matching
 * on aria-controls keeps controls that merely sit next to an expanded button
 * (e.g. beside the open mobile search) responsive.
 */
export function isInOpenPanel(target: EventTarget | null): boolean {
  return (
    target instanceof Node &&
    [...document.querySelectorAll('[aria-expanded="true"][aria-controls]')].some((trigger) => {
      const panelId = trigger.getAttribute('aria-controls')
      return panelId !== null && document.getElementById(panelId)?.contains(target) === true
    })
  )
}

/**
 * Whether a single-key page shortcut should stand down for this key press:
 * modified or auto-repeated keys, keys already handled, typing in a field, or
 * an open modal dialog, which owns the keyboard. Shift is allowed because some
 * layouts need it to type `/` or `?`.
 */
export function shouldIgnoreShortcut(event: KeyboardEvent): boolean {
  return (
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    event.repeat ||
    event.defaultPrevented ||
    isTypingTarget(event.target) ||
    document.querySelector('[aria-modal="true"]') !== null
  )
}
