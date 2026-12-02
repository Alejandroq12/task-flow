import { useEffect, useRef } from 'react'
import { createPath, useLocation, useNavigate } from 'react-router'
import { isInOpenPanel, shouldIgnoreShortcut } from '@/components/layout/keyboard-shortcuts'

/** Key that starts a go-to sequence; the next key picks the page. */
const GO_TO_PREFIX = 'g'

/** How long after the prefix the second key still counts. */
export const GO_TO_TIMEOUT_MS = 1500

/** Second keys of the go-to sequences, in the order the shortcuts dialog lists them. */
export const GO_TO_SHORTCUTS: readonly { key: string; path: string; page: string }[] = [
  { key: 'd', path: '/', page: 'Dashboard' },
  { key: 'm', path: '/my-task', page: 'My Task' },
  { key: 's', path: '/settings', page: 'Settings' },
]

/**
 * Two-key page navigation: `g` then `d`, `m` or `s`. Any other key, or a pause
 * longer than {@link GO_TO_TIMEOUT_MS}, cancels the sequence. Stands down like
 * every page shortcut (typing in a field, an open modal, modifier keys), and
 * inside an open menu or panel, where letters drive type-ahead.
 */
export function useGoToShortcuts() {
  const navigate = useNavigate()
  const location = useLocation()
  // Read by the key handler, which is not re-subscribed on every navigation.
  const currentPathRef = useRef(createPath(location))
  useEffect(() => {
    currentPathRef.current = createPath(location)
  }, [location])

  useEffect(() => {
    let armed = false
    let disarmTimer: ReturnType<typeof setTimeout> | undefined
    const disarm = () => {
      armed = false
      clearTimeout(disarmTimer)
    }

    const onKeyDown = (event: KeyboardEvent) => {
      // Shift on its own is the first half of a capital second key, not a cancel.
      // Letters inside an open menu are its type-ahead.
      if (event.key === 'Shift' || shouldIgnoreShortcut(event) || isInOpenPanel(event.target)) {
        return
      }
      // Lower-cased so Shift or Caps Lock do not break the sequence. Browser
      // autofill fires keydown events with no `key` at all, despite the DOM
      // types; they count as some other key instead of throwing here.
      const key = (event.key as string | undefined)?.toLowerCase() ?? ''
      if (armed) {
        disarm()
        const target = GO_TO_SHORTCUTS.find((shortcut) => shortcut.key === key)
        if (target !== undefined) {
          event.preventDefault()
          // Replace when already there, as a nav link does, so the jump does
          // not stack a duplicate entry that makes Back seem to do nothing.
          void navigate(target.path, { replace: currentPathRef.current === target.path })
          return
        }
      }
      if (key === GO_TO_PREFIX) {
        armed = true
        disarmTimer = setTimeout(disarm, GO_TO_TIMEOUT_MS)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      disarm()
    }
  }, [navigate])
}
