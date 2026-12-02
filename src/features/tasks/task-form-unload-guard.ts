import { useEffect } from 'react'

/**
 * While `active`, asks the browser to confirm before the page is closed or
 * reloaded, so unsaved form edits are not lost to a stray shortcut. Browsers
 * show their own wording; the prompt cannot be customised.
 */
export function useUnloadGuard(active: boolean) {
  useEffect(() => {
    if (!active) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => {
      window.removeEventListener('beforeunload', warn)
    }
  }, [active])
}
