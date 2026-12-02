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

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const [notifications, setNotifications] = useState<AppNotification[]>([])
  const [toasts, setToasts] = useState<AppNotification[]>([])
  const nextId = useRef(0)

  const notify = useCallback<Notify>((message, tone) => {
    const id = nextId.current
    nextId.current += 1
    const notification: AppNotification = { id, message, tone, read: false, createdAt: Date.now() }
    setNotifications((current) => [notification, ...current].slice(0, MAX_HISTORY))
    if (tone === 'success') setToasts((current) => [...current, notification])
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
    setNotifications([])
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
