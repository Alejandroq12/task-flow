import type { AppNotification } from '@/components/ui/notifications-context'

interface ToasterProps {
  toasts: AppNotification[]
  onDismiss: (id: number) => void
}

/**
 * Transient confirmation messages. The live region is always mounted so
 * screen readers pick up toasts added to it later; the bell keeps the history.
 */
export function Toaster({ toasts, onDismiss }: ToasterProps) {
  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed right-4 bottom-4 z-50 flex flex-col items-end gap-2"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="pointer-events-auto flex items-center gap-4 rounded-lg border-l-4 border-secondary-4 bg-neutral-3 py-2 pr-2 pl-4 text-body-m text-neutral-1 shadow-drop-large"
        >
          <p>{toast.message}</p>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => {
              onDismiss(toast.id)
            }}
            className="flex size-6 items-center justify-center rounded text-neutral-2 hover:text-neutral-1"
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
      ))}
    </div>
  )
}
