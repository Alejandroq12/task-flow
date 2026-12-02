import { useSyncExternalStore } from 'react'

/**
 * A shared clock that changes once per day, so due-date labels ("TODAY",
 * "YESTERDAY", overdue colours) stay right when the app is left open across
 * midnight. One timer serves every subscriber and stops with the last one.
 */

const listeners = new Set<() => void>()
let timer: ReturnType<typeof setTimeout> | undefined

const startOfToday = () => {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
}

function notify() {
  for (const listener of listeners) listener()
}

function scheduleMidnight() {
  const now = new Date()
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  // A second of slack so the new day has surely begun when the timer fires.
  timer = setTimeout(
    () => {
      notify()
      scheduleMidnight()
    },
    tomorrow.getTime() - now.getTime() + 1000,
  )
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  if (listeners.size === 1) {
    scheduleMidnight()
    // Timers are throttled in background tabs and stop while the device
    // sleeps; re-check the day as soon as the page is looked at again.
    document.addEventListener('visibilitychange', notify)
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) {
      clearTimeout(timer)
      timer = undefined
      document.removeEventListener('visibilitychange', notify)
    }
  }
}

/**
 * The start of the current local day, in epoch milliseconds. Components using
 * it re-render when the day changes, even when they are memoized.
 */
export function useToday(): number {
  return useSyncExternalStore(subscribe, startOfToday)
}
