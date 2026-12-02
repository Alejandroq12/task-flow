import { describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { NotificationsContext } from '@/components/ui/notifications-context'
import { taskKeys } from '@/features/tasks/queries'
import { useTaskMutation } from '@/features/tasks/use-task-mutation'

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
  const { result } = renderHook(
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
  return { result, invalidate, notify, onClose, onSuccess }
}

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
})
