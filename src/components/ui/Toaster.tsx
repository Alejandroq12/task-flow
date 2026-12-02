import { useEffect, useState } from 'react'
import type { AppNotification } from '@/components/ui/notifications-context'

/** How long a success toast stays on screen before dismissing itself. */
const TOAST_DURATION_MS = 4000

interface ToasterProps {
  toasts: AppNotification[]
  onDismiss: (id: number) => void
}

/**
 * Transient confirmation messages. The live region is always mounted so
 * screen readers pick up toasts added to it later; the bell keeps the history.
 */
export function Toaster({ toasts, onDismiss }: ToasterProps) {
  // Hovering or focusing the stack holds every toast so nobody loses a message
  // mid-read (WCAG 2.2.1); timers restart in full once the pointer/focus leaves.
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const paused = hovered || focused
  // Dismissing the last toast unmounts the element under the pointer/focus, so
  // mouseleave/blur may never arrive; reset so the next toast is not held.
  if (toasts.length === 0 && paused) {
    setHovered(false)
    setFocused(false)
  }

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      onMouseEnter={() => {
        setHovered(true)
      }}
      onMouseLeave={() => {
        setHovered(false)
      }}
      onFocus={() => {
        setFocused(true)
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false)
      }}
      className="pointer-events-none fixed right-4 bottom-4 z-50 flex flex-col items-end gap-2"
    >
      {toasts.map((toast) => (
        <Toast key={toast.id} toast={toast} paused={paused} onDismiss={onDismiss} />
      ))}
    </div>
  )
}

interface ToastProps {
  toast: AppNotification
  paused: boolean
  onDismiss: (id: number) => void
}

function Toast({ toast, paused, onDismiss }: ToastProps) {
  useEffect(() => {
    if (paused) return
    const timer = setTimeout(() => {
      onDismiss(toast.id)
    }, TOAST_DURATION_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [toast.id, paused, onDismiss])

  return (
    <div className="pointer-events-auto flex max-w-[calc(100vw-2rem)] items-center gap-4 rounded-lg border-l-4 border-secondary-4 bg-neutral-3 py-2 pr-2 pl-4 text-body-m text-neutral-1 shadow-drop-large">
      <p className="min-w-0 break-words">{toast.message}</p>
      <button
        type="button"
        aria-label="Dismiss notification"
        onClick={() => {
          onDismiss(toast.id)
        }}
        className="flex size-6 shrink-0 items-center justify-center rounded text-neutral-2 hover:text-neutral-1"
      >
        <span aria-hidden="true">×</span>
      </button>
    </div>
  )
}
