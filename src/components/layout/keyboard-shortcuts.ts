/** Whether a key press is text entry (a field, select or editable region). */
export function isTypingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || target.closest('input, textarea, select') !== null)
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
