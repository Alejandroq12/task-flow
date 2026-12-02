import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  NotificationsContext,
  type AppNotification,
  type Notify,
  type NotificationsContextValue,
} from '@/components/ui/notifications-context'
import { Toaster } from '@/components/ui/Toaster'

/** How many notifications the bell keeps; older ones are dropped. */
const MAX_HISTORY = 10
/** How long a success toast stays on screen before dismissing itself. */
const TOAST_DURATION_MS = 4000

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const [notifications, setNotifications] = useState<AppNotification[]>([])
  const [toasts, setToasts] = useState<AppNotification[]>([])
  const nextId = useRef(0)
  const toastTimers = useRef(new Map<number, ReturnType<typeof setTimeout>>())

  const dismissToast = useCallback((id: number) => {
    clearTimeout(toastTimers.current.get(id))
    toastTimers.current.delete(id)
    setToasts((current) => current.filter((toast) => toast.id !== id))
  }, [])

  const notify = useCallback<Notify>(
    (message, tone) => {
      const id = nextId.current
      nextId.current += 1
      const notification: AppNotification = { id, message, tone, read: false }
      setNotifications((current) => [notification, ...current].slice(0, MAX_HISTORY))
      if (tone === 'success') {
        setToasts((current) => [...current, notification])
        toastTimers.current.set(
          id,
          setTimeout(() => {
            dismissToast(id)
          }, TOAST_DURATION_MS),
        )
      }
    },
    [dismissToast],
  )

  useEffect(() => {
    const timers = toastTimers.current
    return () => {
      timers.forEach((timer) => {
        clearTimeout(timer)
      })
      timers.clear()
    }
  }, [])

  const markAllRead = useCallback(() => {
    setNotifications((current) =>
      current.some((item) => !item.read)
        ? current.map((item) => (item.read ? item : { ...item, read: true }))
        : current,
    )
  }, [])

  const value = useMemo<NotificationsContextValue>(
    () => ({ notify, notifications, markAllRead }),
    [notify, notifications, markAllRead],
  )

  return (
    <NotificationsContext.Provider value={value}>
      {children}
      <Toaster toasts={toasts} onDismiss={dismissToast} />
    </NotificationsContext.Provider>
  )
}
