import { useEffect, useState, useSyncExternalStore } from 'react'
import { onlineManager } from '@tanstack/react-query'

const subscribe = (onChange: () => void) => onlineManager.subscribe(onChange)
const getSnapshot = () => onlineManager.isOnline()

/** How long "You are back online." stays in the live region. */
export const BACK_ONLINE_MESSAGE_MS = 5000

/**
 * Whether TanStack Query considers the app online. Queries and mutations pause
 * while it is false and resume on their own once the connection returns.
 */
export function useIsOnline(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot)
}

/**
 * Explains, while the connection is down, why the board stops refreshing and
 * why a save keeps waiting instead of failing.
 */
export function OfflineBanner() {
  const isOnline = useIsOnline()
  // Remembered so the return of the connection is announced too; the banner
  // simply vanishing tells a screen reader user nothing.
  const [wasOffline, setWasOffline] = useState(!isOnline)
  if (!isOnline && !wasOffline) setWasOffline(true)

  // Once said, the message is cleared so a screen reader user browsing the
  // page later does not come across a stale "back online" line.
  useEffect(() => {
    if (!isOnline || !wasOffline) return
    const timer = setTimeout(() => {
      setWasOffline(false)
    }, BACK_ONLINE_MESSAGE_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [isOnline, wasOffline])

  return (
    // The live region stays mounted (screen readers often skip a region that
    // appears with its content already in it) and only its content changes.
    // aria-live rather than role="status" keeps "Loading tasks" the page's
    // only status. Online it is sr-only, so the empty box adds no layout gap.
    <div
      aria-live="polite"
      aria-atomic="true"
      className={
        isOnline
          ? 'sr-only'
          : 'flex flex-col gap-1 rounded-lg bg-tertiary-4/10 px-4 py-2 text-body-m text-tertiary-4'
      }
    >
      {isOnline ? (
        wasOffline && <p>You are back online.</p>
      ) : (
        <>
          <p className="font-semibold">You are offline.</p>
          <p>Tasks may be out of date. Changes you save will be sent once you are back online.</p>
        </>
      )}
    </div>
  )
}
