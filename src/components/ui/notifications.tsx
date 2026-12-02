import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  NotificationsContext,
  type AppNotification,
  type Notify,
  type NotificationsContextValue,
} from '@/components/ui/notifications-context'
import { Toaster } from '@/components/ui/Toaster'

/** How many notifications the bell keeps; older ones are dropped. */
const MAX_HISTORY = 10
/** How many toasts may be stacked at once; the oldest makes way for a new one. */
const MAX_TOASTS = 3

/** Holds notification history and renders the toast stack; mount once near the root. */
export function NotificationsProvider({ children }: { children: ReactNode }) {
  const [notifications, setNotifications] = useState<AppNotification[]>([])
  const [toasts, setToasts] = useState<AppNotification[]>([])
  const nextId = useRef(0)

  const notify = useCallback<Notify>((message, tone) => {
    const id = nextId.current
    nextId.current += 1
    const notification: AppNotification = { id, message, tone, read: false, createdAt: Date.now() }
    setNotifications((current) => [notification, ...current].slice(0, MAX_HISTORY))
    // A repeat of a message already on screen (saving twice in a row) replaces
    // it rather than stacking an identical toast; its timer starts over.
    if (tone === 'success') {
      setToasts((current) =>
        [...current.filter((toast) => toast.message !== message), notification].slice(-MAX_TOASTS),
      )
    }
  }, [])

  const dismissToast = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id))
  }, [])

  const markAllRead = useCallback(() => {
    setNotifications((current) =>
      current.some((item) => !item.read)
        ? current.map((item) => (item.read ? item : { ...item, read: true }))
        : current,
    )
  }, [])

  const clearAll = useCallback(() => {
    // Keep the same array when already empty so context consumers skip a render.
    setNotifications((current) => (current.length === 0 ? current : []))
  }, [])

  const value = useMemo<NotificationsContextValue>(
    () => ({ notify, notifications, markAllRead, clearAll }),
    [notify, notifications, markAllRead, clearAll],
  )

  return (
    <NotificationsContext.Provider value={value}>
      {children}
      <Toaster toasts={toasts} onDismiss={dismissToast} />
    </NotificationsContext.Provider>
  )
}
