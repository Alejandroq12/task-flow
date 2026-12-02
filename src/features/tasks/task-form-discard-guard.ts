import { useRef, useState } from 'react'

/**
 * Asks before a form with unsaved edits is closed, so a stray Escape or
 * backdrop click cannot throw away a half-written task.
 *
 * `dismiss` closes at once when nothing changed and otherwise raises the
 * "discard?" question (`isConfirming`); pressing close again while it waits
 * brings focus back to its Keep editing button, `keepEditingRef`.
 * `keepEditing` answers it, returning focus to the control that was focused
 * when it was raised, or to the element with `fallbackId` when that control
 * is gone or outside the Tab order.
 */
export function useDiscardGuard({
  isDirty,
  isBlocked,
  onClose,
  fallbackId,
}: {
  isDirty: boolean
  /** Closing is not allowed at all, e.g. while a save is in flight. */
  isBlocked: boolean
  onClose: () => void
  fallbackId: string
}) {
  const [isConfirming, setIsConfirming] = useState(false)
  /** The control focused when the question was raised. */
  const openerRef = useRef<HTMLElement | null>(null)
  const keepEditingRef = useRef<HTMLButtonElement>(null)

  const dismiss = () => {
    if (isBlocked) return
    if (!isDirty) {
      onClose()
      return
    }
    if (isConfirming) {
      // Closing again (the mobile X, the backdrop) while the question waits:
      // bring the user back to it rather than doing nothing they can perceive.
      keepEditingRef.current?.focus()
      return
    }
    const active = document.activeElement
    openerRef.current = active instanceof HTMLElement ? active : null
    setIsConfirming(true)
  }

  const keepEditing = () => {
    setIsConfirming(false)
    // The question is about to unmount with focus inside it. Go back to where
    // the user was, unless that control is gone or outside the Tab order (a
    // Cancel button the question replaced, a backdrop); then the fallback.
    const opener = openerRef.current
    openerRef.current = null
    const canReturn = opener !== null && opener.isConnected && opener.tabIndex >= 0
    ;(canReturn ? opener : document.getElementById(fallbackId))?.focus()
  }

  return { isConfirming, dismiss, keepEditing, keepEditingRef }
}
