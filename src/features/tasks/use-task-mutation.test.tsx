import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { act, renderHook, waitFor } from '@testing-library/react'
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ClientError } from 'graphql-request'
import { NotificationsContext } from '@/components/ui/notifications-context'
import { taskKeys } from '@/features/tasks/queries'
import { saveErrorHint, useTaskMutation } from '@/features/tasks/use-task-mutation'

function setup(mutationFn: (input: string) => Promise<string>) {
  const queryClient = new QueryClient()
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
  const notify = vi.fn()
  const onClose = vi.fn()
  const onSuccess = vi.fn()
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <NotificationsContext.Provider
        value={{ notify, notifications: [], markAllRead: vi.fn(), clearAll: vi.fn() }}
      >
        {children}
      </NotificationsContext.Provider>
    </QueryClientProvider>
  )
  const { result, unmount } = renderHook(
    () =>
      useTaskMutation({
        mutationFn,
        successMessage: 'Saved.',
        errorMessage: 'Failed.',
        onClose,
        onSuccess,
      }),
    { wrapper },
  )
  return { result, unmount, queryClient, invalidate, notify, onClose, onSuccess }
}

afterEach(() => {
  onlineManager.setOnline(true)
})

describe('useTaskMutation', () => {
  it('notifies, closes and refetches every task list on success', async () => {
    const { result, invalidate, notify, onClose, onSuccess } = setup((input) =>
      Promise.resolve(`saved ${input}`),
    )
    act(() => {
      result.current.mutate('task')
    })
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(onSuccess).toHaveBeenCalledWith('saved task')
    expect(notify).toHaveBeenCalledWith('Saved.', 'success')
    expect(onClose).toHaveBeenCalledOnce()
    expect(invalidate).toHaveBeenCalledWith({ queryKey: taskKeys.all })
  })

  it('notifies, keeps the form open and still refetches on failure', async () => {
    const { result, invalidate, notify, onClose, onSuccess } = setup(() =>
      Promise.reject(new Error('network down')),
    )
    act(() => {
      result.current.mutate('task')
    })
    await waitFor(() => {
      expect(result.current.isError).toBe(true)
    })
    expect(notify).toHaveBeenCalledWith('Failed.', 'error')
    expect(onClose).not.toHaveBeenCalled()
    expect(onSuccess).not.toHaveBeenCalled()
    // The server may have applied a write whose response was lost.
    expect(invalidate).toHaveBeenCalledWith({ queryKey: taskKeys.all })
  })

  it('runs onSuccess before closing the form', async () => {
    const { result, onClose, onSuccess } = setup(() => Promise.resolve('ok'))
    act(() => {
      result.current.mutate('task')
    })
    await waitFor(() => {
      expect(onClose).toHaveBeenCalledOnce()
    })
    const [successOrder] = onSuccess.mock.invocationCallOrder
    const [closeOrder] = onClose.mock.invocationCallOrder
    expect(successOrder).toBeLessThan(closeOrder ?? 0)
  })

  it('waits while offline and saves once the connection returns', async () => {
    const mutationFn = vi.fn((input: string) => Promise.resolve(`saved ${input}`))
    onlineManager.setOnline(false)
    const { result, notify, onClose } = setup(mutationFn)
    act(() => {
      result.current.mutate('task')
    })
    await waitFor(() => {
      expect(result.current.isPaused).toBe(true)
    })
    expect(mutationFn).not.toHaveBeenCalled()
    expect(notify).not.toHaveBeenCalled()

    act(() => {
      onlineManager.setOnline(true)
    })
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(mutationFn).toHaveBeenCalledOnce()
    expect(notify).toHaveBeenCalledWith('Saved.', 'success')
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('still notifies but does not close a form already gone when a queued save lands', async () => {
    onlineManager.setOnline(false)
    const { result, unmount, queryClient, notify, onClose, onSuccess } = setup((input) =>
      Promise.resolve(`saved ${input}`),
    )
    // Stands in for the app root, whose provider stays mounted after the
    // dialog goes and resumes paused mutations when the connection returns.
    queryClient.mount()
    act(() => {
      result.current.mutate('task')
    })
    await waitFor(() => {
      expect(result.current.isPaused).toBe(true)
    })
    // The user closed the dialog while the save waited for the connection.
    unmount()

    act(() => {
      onlineManager.setOnline(true)
    })
    await waitFor(() => {
      expect(notify).toHaveBeenCalledWith('Saved.', 'success')
    })
    expect(onSuccess).toHaveBeenCalledWith('saved task')
    expect(onClose).not.toHaveBeenCalled()
    queryClient.unmount()
  })

  it('builds the messages from the input when given functions', async () => {
    const queryClient = new QueryClient()
    const notify = vi.fn()
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>
        <NotificationsContext.Provider
          value={{ notify, notifications: [], markAllRead: vi.fn(), clearAll: vi.fn() }}
        >
          {children}
        </NotificationsContext.Provider>
      </QueryClientProvider>
    )
    const { result } = renderHook(
      () =>
        useTaskMutation({
          mutationFn: (name: string): Promise<string> =>
            name === 'Broken' ? Promise.reject(new Error('nope')) : Promise.resolve(name),
          successMessage: (name) => `Saved ${name}.`,
          errorMessage: (name) => `Could not save ${name}.`,
          onClose: vi.fn(),
        }),
      { wrapper },
    )

    act(() => {
      result.current.mutate('Slack')
    })
    await waitFor(() => {
      expect(notify).toHaveBeenCalledWith('Saved Slack.', 'success')
    })
    act(() => {
      result.current.mutate('Broken')
    })
    await waitFor(() => {
      expect(notify).toHaveBeenCalledWith('Could not save Broken.', 'error')
    })
  })
})

describe('saveErrorHint', () => {
  const clientError = (status: number) =>
    new ClientError(
      { status, headers: new Headers(), body: '' },
      { query: 'mutation UpdateTask { updateTask { id } }' },
    )

  it('points at the connection when the request got no answer', () => {
    expect(saveErrorHint(new TypeError('Failed to fetch'))).toMatch(/check your connection/i)
    expect(saveErrorHint(null)).toMatch(/check your connection/i)
  })

  it('does not blame the connection when the server answered with an error', () => {
    for (const status of [200, 400, 503]) {
      expect(saveErrorHint(clientError(status))).toBe(
        'The server could not complete it. Try again in a moment.',
      )
    }
  })

  it('asks the user to wait when too many changes were sent', () => {
    expect(saveErrorHint(clientError(429))).toBe(
      'Too many changes were sent in a short time. Wait a minute and try again.',
    )
  })
})
