import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { AppNotification } from '@/components/ui/notifications-context'
import { isDialogOpen } from '@/components/ui/use-dialog-focus'

/** The shortest time a success toast stays on screen before dismissing itself. */
const MIN_TOAST_DURATION_MS = 4000
/** The longest; past this the bell's history is the better place to read it. */
const MAX_TOAST_DURATION_MS = 10_000
/** Reading time per character, about 200 words a minute. */
const MS_PER_CHARACTER = 60

/**
 * Messages name the task they are about, so a long task name makes a long
 * toast; it gets the time to read it rather than the same four seconds.
 */
function toastDuration(message: string): number {
  return Math.min(
    Math.max(message.length * MS_PER_CHARACTER, MIN_TOAST_DURATION_MS),
    MAX_TOAST_DURATION_MS,
  )
}

function subscribeToVisibility(onChange: () => void) {
  document.addEventListener('visibilitychange', onChange)
  return () => {
    document.removeEventListener('visibilitychange', onChange)
  }
}

const isPageHidden = () => document.visibilityState === 'hidden'

interface ToasterProps {
  toasts: AppNotification[]
  onDismiss: (id: number) => void
}

/**
 * Transient confirmation messages. The live region is always mounted so
 * screen readers pick up toasts added to it later; the bell keeps the history.
 */
export function Toaster({ toasts, onDismiss }: ToasterProps) {
  const stackRef = useRef<HTMLDivElement>(null)
  // Where focus came from before entering the stack, to hand it back once the
  // toast holding it is closed.
  const returnFocusRef = useRef<HTMLElement | null>(null)
  // Hovering or focusing the stack holds every toast so nobody loses a message
  // mid-read (WCAG 2.2.1); timers restart in full once the pointer/focus leaves.
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  // A save that finishes while the user is in another tab would otherwise
  // toast to nobody; its timer waits until the page is visible again.
  const pageHidden = useSyncExternalStore(subscribeToVisibility, isPageHidden, () => false)
  const paused = hovered || focused || pageHidden
  // Dismissing the last toast unmounts the element under the pointer/focus, so
  // pointerleave/blur may never arrive; reset so the next toast is not held.
  if (toasts.length === 0 && (hovered || focused)) {
    setHovered(false)
    setFocused(false)
  }

  // Toasts sit at the end of the page, a long way off by Tab. F8 (the key
  // other toolkits use for this) jumps to the newest one; closing the last
  // toast then hands focus back to where the user was. A modal dialog keeps
  // focus inside itself and would pull it straight back, so F8 is left alone.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'F8' || event.defaultPrevented || isDialogOpen()) return
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
      const newest = [...(stackRef.current?.querySelectorAll('button') ?? [])].at(-1)
      if (newest === undefined) return
      event.preventDefault()
      newest.focus()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  // Removing a toast removes its focused button, which would drop focus to
  // <body> and leave the stack paused. Focus moves to the neighbouring toast,
  // or back to where it was before the stack.
  const moveFocusOff = (button: HTMLButtonElement, toNeighbour: boolean) => {
    const buttons = [...(stackRef.current?.querySelectorAll('button') ?? [])]
    const index = buttons.indexOf(button)
    const neighbour = toNeighbour ? (buttons[index + 1] ?? buttons[index - 1]) : undefined
    const next = neighbour ?? returnFocusRef.current
    if (next?.isConnected) next.focus()
    else button.blur()
  }

  // A keyboard user moves on to the next toast; a pointer user goes back.
  const closeFromButton = (id: number, button: HTMLButtonElement, fromKeyboard: boolean) => {
    if (button === document.activeElement) moveFocusOff(button, fromKeyboard)
    // The toast leaves from under the pointer, so no pointerleave follows even
    // when the pointer is now over empty page; the rest of the stack would be
    // held until the next hover. If another toast slides under the pointer,
    // its pointerover marks the stack hovered again.
    if (!fromKeyboard) setHovered(false)
    onDismiss(id)
  }

  // A toast can also go while focused without its button being used: the
  // stack cap drops the oldest when a new one arrives, and a repeat of the
  // same message replaces it.
  const releaseFocus = (button: HTMLButtonElement) => {
    moveFocusOff(button, true)
  }

  return (
    <div
      ref={stackRef}
      aria-live="polite"
      aria-atomic="false"
      // Pointer rather than mouse events: after a tap, a touch screen sends
      // mouseenter but no mouseleave until the next tap elsewhere, which held
      // every toast meanwhile. A touch pointer leaves as soon as it lifts.
      onPointerEnter={() => {
        setHovered(true)
      }}
      onPointerLeave={() => {
        setHovered(false)
      }}
      onFocus={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          returnFocusRef.current =
            event.relatedTarget instanceof HTMLElement ? event.relatedTarget : null
        }
        setFocused(true)
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false)
      }}
      // Below lg the stack sits above the floating Add task button (bottom-4,
      // 4rem tall) instead of covering it.
      className="pointer-events-none fixed right-4 bottom-24 z-50 flex flex-col items-end gap-2 lg:bottom-4"
    >
      {toasts.map((toast) => (
        <Toast
          key={toast.id}
          toast={toast}
          paused={paused}
          onDismiss={onDismiss}
          onClose={closeFromButton}
          onRemovedWithFocus={releaseFocus}
        />
      ))}
    </div>
  )
}

interface ToastProps {
  toast: AppNotification
  paused: boolean
  /** Called when the toast times out. */
  onDismiss: (id: number) => void
  /** Called from the close button, or Escape while it has focus. */
  onClose: (id: number, button: HTMLButtonElement, fromKeyboard: boolean) => void
  /** Called while the toast unmounts with focus on its button, still in the DOM. */
  onRemovedWithFocus: (button: HTMLButtonElement) => void
}

function Toast({ toast, paused, onDismiss, onClose, onRemovedWithFocus }: ToastProps) {
  const messageId = useId()
  const buttonRef = useRef<HTMLButtonElement>(null)
  const onRemovedWithFocusRef = useRef(onRemovedWithFocus)
  useLayoutEffect(() => {
    onRemovedWithFocusRef.current = onRemovedWithFocus
  })
  // A layout cleanup runs before React detaches the toast, so its neighbours
  // can still be found and focus never passes through <body>.
  useLayoutEffect(() => {
    const button = buttonRef.current
    return () => {
      if (button !== null && button === document.activeElement) {
        onRemovedWithFocusRef.current(button)
      }
    }
  }, [])
  useEffect(() => {
    if (paused) return
    const timer = setTimeout(() => {
      onDismiss(toast.id)
    }, toastDuration(toast.message))
    return () => {
      clearTimeout(timer)
    }
  }, [toast.id, toast.message, paused, onDismiss])

  // Slides in from its @starting-style; the global reduced-motion rule makes
  // the transition instant. The transparent outline is for forced-colors mode,
  // which drops the background and shadow that otherwise mark the toast's edge.
  // A long task name wraps at a readable 28rem instead of running across the
  // whole page on wide screens.
  return (
    <div className="pointer-events-auto flex max-w-[min(28rem,calc(100vw-2rem))] items-center gap-4 rounded-lg border-l-4 border-secondary-4 bg-neutral-3 py-2 pr-2 pl-4 text-body-m text-neutral-1 shadow-drop-large outline outline-transparent transition-[opacity,translate] duration-200 ease-out starting:translate-y-2 starting:opacity-0">
      <p id={messageId} className="min-w-0 break-words">
        {toast.message}
      </p>
      <button
        ref={buttonRef}
        type="button"
        aria-label="Dismiss notification"
        // Several stacked toasts share the label; the message tells them apart.
        aria-describedby={messageId}
        onClick={(event) => {
          // detail is 0 for a click synthesised from Enter/Space.
          onClose(toast.id, event.currentTarget, event.detail === 0)
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Escape') return
          // Escape here means this toast, not a drawer or menu behind it.
          event.stopPropagation()
          // Focus moves on to the next toast, so a held key would otherwise
          // close the whole stack one repeat at a time.
          if (event.repeat) return
          onClose(toast.id, event.currentTarget, true)
        }}
        className="flex size-6 shrink-0 items-center justify-center rounded text-neutral-2 hover:text-neutral-1"
      >
        <span aria-hidden="true">×</span>
      </button>
    </div>
  )
}
