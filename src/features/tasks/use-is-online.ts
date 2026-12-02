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
