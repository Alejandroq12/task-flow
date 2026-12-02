import { useEffect, useRef, type KeyboardEvent as ReactKeyboardEvent } from 'react'

const FOCUSABLE_SELECTOR = 'a[href], button, input, select, textarea, [tabindex]'

export function useDialogFocus(onEscape: () => void) {
  const containerRef = useRef<HTMLDivElement>(null)
  // Captured once on the first render, before the dialog moves focus inside itself.
  const openerRef = useRef(document.activeElement)

  useEffect(() => {
    const opener = openerRef.current
    return () => {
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
      if (event.key === 'Escape') onEscapeRef.current()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  const trapFocus = (event: ReactKeyboardEvent) => {
    if (event.key !== 'Tab' || containerRef.current === null) return
    const focusables = [...containerRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)]
      .filter((el) => el.tabIndex !== -1 && !el.hasAttribute('disabled'))
      .filter((el) => el.getClientRects().length > 0)
    const first = focusables.at(0)
    const last = focusables.at(-1)
    if (first === undefined || last === undefined) return
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  return { containerRef, trapFocus }
}
