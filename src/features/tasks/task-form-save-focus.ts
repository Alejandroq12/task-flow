import { useEffect, useRef, type RefObject } from 'react'

/**
 * Keeps focus inside the form across a failed save. The submit buttons are
 * disabled while saving, which drops the focus of the one that was clicked
 * onto <body>, outside the dialog's focus trap.
 *
 * Call the returned function as a save starts. If the form is still open once
 * the save settles (it failed) and focus was lost meanwhile, focus goes back
 * to where the save started, or to the element with `fallbackId` when that
 * control is gone. Focus the user moved elsewhere meanwhile is left alone.
 */
export function useSaveFocusReturn(
  isPending: boolean,
  containerRef: RefObject<HTMLElement | null>,
  fallbackId: string,
): () => void {
  /** The control a save was started from, until that save settles. */
  const originRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (isPending) return
    const origin = originRef.current
    originRef.current = null
    const active = document.activeElement
    if (origin === null || (active !== null && active !== document.body)) return
    const canReturn = origin.isConnected && containerRef.current?.contains(origin) === true
    ;(canReturn ? origin : document.getElementById(fallbackId))?.focus()
  }, [isPending, containerRef, fallbackId])

  return () => {
    const active = document.activeElement
    originRef.current = active instanceof HTMLElement ? active : null
  }
}
