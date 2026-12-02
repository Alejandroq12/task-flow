import { createContext, useContext } from 'react'

export interface AppNotification {
  id: number
  message: string
  tone: 'success' | 'error'
  read: boolean
  /** Epoch milliseconds when `notify` was called. */
  createdAt: number
}

export type Notify = (message: string, tone: AppNotification['tone']) => void

export interface NotificationsContextValue {
  notify: Notify
  notifications: AppNotification[]
  markAllRead: () => void
  clearAll: () => void
}

export const NotificationsContext = createContext<NotificationsContextValue | null>(null)

function useNotificationsContext(): NotificationsContextValue {
  const value = useContext(NotificationsContext)
  if (value === null) {
    throw new Error('Notification hooks require a NotificationsProvider above — check main.tsx')
  }
  return value
}

/**
 * Returns `notify(message, tone)`. Every call is kept in the bell's history;
 * `'success'` also shows a transient toast, while `'error'` is expected to be
 * explained inline by the caller (e.g. an alert in the dialog that failed).
 */
export function useNotify(): Notify {
  return useNotificationsContext().notify
}

/** History for the bell: newest first, capped, with read/clear actions. */
export function useNotifications(): Pick<
  NotificationsContextValue,
  'notifications' | 'markAllRead' | 'clearAll'
> {
  const { notifications, markAllRead, clearAll } = useNotificationsContext()
  return { notifications, markAllRead, clearAll }
}
