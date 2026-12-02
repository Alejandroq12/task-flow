import { useSyncExternalStore } from 'react'
import { onlineManager } from '@tanstack/react-query'

const subscribe = (onChange: () => void) => onlineManager.subscribe(onChange)
const getSnapshot = () => onlineManager.isOnline()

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
  if (isOnline) return null
  return (
    // Mounted only while offline, so the status message is announced once
    // when the connection drops rather than kept as an empty live region.
    <div
      role="status"
      className="flex flex-col gap-1 rounded-lg bg-tertiary-4/10 px-4 py-2 text-body-m text-tertiary-4"
    >
      <p className="font-semibold">You are offline.</p>
      <p>Tasks may be out of date. Changes you save will be sent once you are back online.</p>
    </div>
  )
}
