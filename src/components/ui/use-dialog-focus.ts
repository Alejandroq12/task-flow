import { useEffect, useRef, type KeyboardEvent as ReactKeyboardEvent } from 'react'

// Everything the browser puts in the Tab order by default, plus explicit
// tabindex; the filter in tabbables() then drops what Tab would skip.
const FOCUSABLE_SELECTOR =
  'a[href], area[href], button, input, select, textarea, summary, iframe, [tabindex]'

function isRadio(el: HTMLElement): el is HTMLInputElement {
  return el instanceof HTMLInputElement && el.type === 'radio'
}

/**
 * Controls Tab can reach inside `container`, in DOM order. `:disabled` also
 * covers controls inside a disabled `<fieldset>`; any negative tabindex takes
 * an element out of the sequence; elements without boxes (hidden, display:
 * none) or that are invisible (visibility: hidden, e.g. a panel collapsed
 * with `invisible`) are skipped, as is anything in an `inert` subtree, which
 * the browser will not focus at all. A named radio group is a single stop, as in
 * the browser: its checked radio, or its first one while none is checked.
 */
function tabbables(container: HTMLElement): HTMLElement[] {
  const candidates = [...container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)].filter(
    (el) =>
      el.tabIndex >= 0 &&
      !el.matches(':disabled') &&
      el.closest('[inert]') === null &&
      el.getClientRects().length > 0 &&
      !['hidden', 'collapse'].includes(getComputedStyle(el).visibility),
  )
  return candidates.filter((el) => {
    if (!isRadio(el) || el.name === '') return true
    const group = candidates.filter(
      (other): other is HTMLInputElement =>
        isRadio(other) && other.name === el.name && other.form === el.form,
    )
    return group.some((radio) => radio.checked) ? el.checked : el === group[0]
  })
}

/**
 * The Tab stop `el` stands for in `stops`: itself, or for a radio of a named
 * group, the group's stop. Shift+Tab into a group with nothing checked lands on
 * its last radio, which is not the stop but still belongs to it.
 */
function stopOf(el: HTMLElement, stops: HTMLElement[]): HTMLElement | undefined {
  if (stops.includes(el)) return el
  if (!isRadio(el) || el.name === '') return undefined
  return stops.find((stop) => isRadio(stop) && stop.name === el.name && stop.form === el.form)
}

/**
 * Containers of the mounted dialogs, oldest first. Only the newest one keeps
 * focus, so two dialogs open at once never pull focus back and forth.
 */
const openDialogs: HTMLElement[] = []

/** Whether a dialog using this hook is mounted, so the page behind is out of reach. */
export function isDialogOpen(): boolean {
  return openDialogs.length > 0
}

/**
 * Modal keyboard behaviour for a dialog rendered while mounted.
 *
 * - Calls `onEscape` when Escape is pressed anywhere in the window, unless
 *   it is a held key repeating, during IME composition, already handled (`preventDefault`) by a control
 *   inside, or while a dialog opened later is still mounted.
 * - `trapFocus` (attach as the container's `onKeyDown`) cycles Tab within
 *   `containerRef`, unless a control inside already handled the key.
 * - Focus that lands outside the container any other way (a click on the page
 *   behind, a script) is sent back to where it last was inside.
 * - Returns focus to the element that was focused before the dialog opened
 *   when the dialog unmounts.
 *
 * Initial focus is left to the dialog (e.g. `autoFocus` on its first control);
 * if it sets none, the first tabbable control gets it.
 */
export function useDialogFocus(onEscape: () => void) {
  const containerRef = useRef<HTMLDivElement>(null)
  // Captured once on the first render, before the dialog moves focus inside itself.
  const openerRef = useRef(document.activeElement)

  // Declared before the focus-return effect so its cleanup runs first and does
  // not pull the returned focus straight back.
  useEffect(() => {
    const container = containerRef.current
    if (container === null) return
    openDialogs.push(container)
    const active = document.activeElement
    let lastInside = active instanceof HTMLElement && container.contains(active) ? active : null
    const onFocusIn = (event: FocusEvent) => {
      const { target } = event
      if (openDialogs.at(-1) !== container || !(target instanceof HTMLElement)) return
      if (container.contains(target)) {
        lastInside = target
        return
      }
      // The last focused control may have unmounted since (a closed menu) or
      // been disabled (a submit button while saving), and no longer take focus.
      if (lastInside !== null && container.contains(lastInside)) lastInside.focus()
      if (!container.contains(document.activeElement)) tabbables(container).at(0)?.focus()
    }
    document.addEventListener('focusin', onFocusIn)
    // A dialog that sets no initial focus would leave it on the page behind.
    if (lastInside === null) tabbables(container).at(0)?.focus()
    return () => {
      document.removeEventListener('focusin', onFocusIn)
      openDialogs.splice(openDialogs.indexOf(container), 1)
    }
  }, [])

  // StrictMode replays every mount as mount → unmount → mount. The simulated
  // unmount hands focus back to the opener, behind the still-open dialog; this
  // remembers where focus was so the replayed mount can take it back.
  const reclaimRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    const opener = openerRef.current
    reclaimRef.current?.focus()
    reclaimRef.current = null
    return () => {
      const active = document.activeElement
      reclaimRef.current = active instanceof HTMLElement && active !== document.body ? active : null
      if (opener instanceof HTMLElement) opener.focus()
    }
  }, [])

  // Callers pass inline callbacks; reading the latest one through a ref keeps a
  // single keydown listener for the dialog's lifetime instead of re-binding it
  // on every render.
  const onEscapeRef = useRef(onEscape)
  useEffect(() => {
    onEscapeRef.current = onEscape
  })

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // A control that consumed Escape itself (closing its own popup, say)
      // marks it handled; the dialog stays open for the next press. A held key
      // repeats, and would close every layer under this one in turn.
      if (event.key !== 'Escape' || event.repeat) return
      if (event.isComposing || event.defaultPrevented) return
      // With dialogs stacked, one Escape closes only the one on top.
      const container = containerRef.current
      if (container !== null && openDialogs.at(-1) !== container) return
      onEscapeRef.current()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  const trapFocus = (event: ReactKeyboardEvent) => {
    // A control inside that handled Tab itself (accepting a suggestion, its
    // own nested cycle) has already decided where focus goes.
    if (event.key !== 'Tab' || event.defaultPrevented || containerRef.current === null) return
    const focusables = tabbables(containerRef.current)
    const first = focusables.at(0)
    const last = focusables.at(-1)
    if (first === undefined || last === undefined) {
      // Nothing to cycle through (every control disabled while saving, say):
      // Tab would otherwise carry focus out to the page behind.
      event.preventDefault()
      return
    }
    const active = document.activeElement
    const current = active instanceof HTMLElement ? stopOf(active, focusables) : undefined
    if (current === undefined) {
      // Focus is inside the dialog but on a node outside the Tab cycle (e.g. a
      // tabindex="-1" element focused from script): re-enter the cycle at its edge
      // instead of letting the browser move focus out of the dialog.
      event.preventDefault()
      ;(event.shiftKey ? last : first).focus()
    } else if (event.shiftKey && current === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && current === last) {
      event.preventDefault()
      first.focus()
    }
  }

  return { containerRef, trapFocus }
}
