import { describe, expect, it } from 'vitest'
import { render, renderHook, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  useNotifications,
  useNotify,
  type AppNotification,
} from '@/components/ui/notifications-context'
import { stubNotifications } from '@/test/notifications'

function SaveButton() {
  const notify = useNotify()
  return (
    <button
      type="button"
      onClick={() => {
        notify('Task saved', 'success')
      }}
    >
      Save
    </button>
  )
}

const saved: AppNotification = {
  id: 1,
  message: 'Task saved',
  tone: 'success',
  read: false,
  createdAt: Date.UTC(2026, 7, 6, 12),
}

describe('stubNotifications', () => {
  it('records what a component announces', async () => {
    const { notify, NotificationsStub } = stubNotifications()
    render(
      <NotificationsStub>
        <SaveButton />
      </NotificationsStub>,
    )

    await userEvent.setup().click(screen.getByRole('button', { name: 'Save' }))

    expect(notify).toHaveBeenCalledExactlyOnceWith('Task saved', 'success')
    // A stub: nothing is shown on screen.
    expect(screen.queryByText('Task saved')).not.toBeInTheDocument()
  })

  it('serves the history it was given and spies on the bell actions', () => {
    const { markAllRead, clearAll, NotificationsStub } = stubNotifications([saved])
    const { result } = renderHook(() => useNotifications(), { wrapper: NotificationsStub })

    expect(result.current.notifications).toEqual([saved])
    result.current.markAllRead()
    result.current.clearAll()
    expect(markAllRead).toHaveBeenCalledOnce()
    expect(clearAll).toHaveBeenCalledOnce()
  })

  it('starts with an empty history', () => {
    const { NotificationsStub } = stubNotifications()
    const { result } = renderHook(() => useNotifications(), { wrapper: NotificationsStub })
    expect(result.current.notifications).toEqual([])
  })

  it('gives each call its own spies', () => {
    const first = stubNotifications()
    const second = stubNotifications()
    const { result } = renderHook(() => useNotify(), { wrapper: second.NotificationsStub })
    result.current('Hello', 'success')
    expect(first.notify).not.toHaveBeenCalled()
    expect(second.notify).toHaveBeenCalledOnce()
  })
})
