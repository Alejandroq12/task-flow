import { createElement, type ReactNode } from 'react'
import { vi } from 'vitest'
import {
  NotificationsContext,
  type AppNotification,
  type NotificationsContextValue,
  type Notify,
} from '@/components/ui/notifications-context'

/**
 * A stand-in for `NotificationsProvider` whose functions are spies, for tests
 * that only check what was announced (`notify` calls) without rendering toasts
 * or the bell. Pass `notifications` to seed the history `useNotifications`
 * reads. Use `renderWithProviders` instead to exercise the real provider.
 *
 * @example
 * const { notify, NotificationsStub } = stubNotifications()
 * render(<NotificationsStub><SaveButton /></NotificationsStub>)
 * await user.click(screen.getByRole('button', { name: 'Save' }))
 * expect(notify).toHaveBeenCalledWith('Task saved', 'success')
 *
 * It also works as a `renderHook` wrapper: `{ wrapper: NotificationsStub }`.
 */
export function stubNotifications(notifications: AppNotification[] = []) {
  const value = {
    notify: vi.fn<Notify>(),
    notifications,
    markAllRead: vi.fn<() => void>(),
    clearAll: vi.fn<() => void>(),
  } satisfies NotificationsContextValue

  function NotificationsStub({ children }: { children?: ReactNode }) {
    return createElement(NotificationsContext.Provider, { value }, children)
  }

  return { ...value, NotificationsStub }
}
