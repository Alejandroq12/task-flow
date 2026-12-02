import { useEffect, useId, useRef, useState } from 'react'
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
  const stackRef = useRef<HTMLDivElement>(null)
  // Where focus came from before entering the stack, to hand it back once the
  // toast holding it is closed.
  const returnFocusRef = useRef<HTMLElement | null>(null)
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

  // Closing a toast removes its focused button, which would drop focus to
  // <body> and leave the stack paused. A keyboard user moves on to the next
  // toast; otherwise focus goes back to where it was before the stack.
  const closeFromButton = (id: number, button: HTMLButtonElement, fromKeyboard: boolean) => {
    if (button === document.activeElement) {
      const buttons = [...(stackRef.current?.querySelectorAll('button') ?? [])]
      const index = buttons.indexOf(button)
      const neighbour = fromKeyboard ? (buttons[index + 1] ?? buttons[index - 1]) : undefined
      const next = neighbour ?? returnFocusRef.current
      if (next?.isConnected) next.focus()
      else button.blur()
    }
    onDismiss(id)
  }

  return (
    <div
      ref={stackRef}
      aria-live="polite"
      aria-atomic="false"
      onMouseEnter={() => {
        setHovered(true)
      }}
      onMouseLeave={() => {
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
      className="pointer-events-none fixed right-4 bottom-4 z-50 flex flex-col items-end gap-2"
    >
      {toasts.map((toast) => (
        <Toast
          key={toast.id}
          toast={toast}
          paused={paused}
          onDismiss={onDismiss}
          onClose={closeFromButton}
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
}

function Toast({ toast, paused, onDismiss, onClose }: ToastProps) {
  const messageId = useId()
  useEffect(() => {
    if (paused) return
    const timer = setTimeout(() => {
      onDismiss(toast.id)
    }, TOAST_DURATION_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [toast.id, paused, onDismiss])

  // Slides in from its @starting-style; the global reduced-motion rule makes
  // the transition instant.
  return (
    <div className="pointer-events-auto flex max-w-[calc(100vw-2rem)] items-center gap-4 rounded-lg border-l-4 border-secondary-4 bg-neutral-3 py-2 pr-2 pl-4 text-body-m text-neutral-1 shadow-drop-large transition-[opacity,translate] duration-200 ease-out starting:translate-y-2 starting:opacity-0">
      <p id={messageId} className="min-w-0 break-words">
        {toast.message}
      </p>
      <button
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
          onClose(toast.id, event.currentTarget, true)
        }}
        className="flex size-6 shrink-0 items-center justify-center rounded text-neutral-2 hover:text-neutral-1"
      >
        <span aria-hidden="true">×</span>
      </button>
    </div>
  )
}
