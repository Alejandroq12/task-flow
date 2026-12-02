import { afterEach, describe, expect, it } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { onlineManager } from '@tanstack/react-query'
import { useQueuedSaveCount } from '@/features/tasks/use-queued-saves'
import { createQueryWrapper } from '@/test/query'

afterEach(() => {
  onlineManager.setOnline(true)
})

describe('useQueuedSaveCount', () => {
  it('counts saves paused offline and drops them once they are sent', async () => {
    const { queryClient, wrapper } = createQueryWrapper()
    const { result } = renderHook(() => useQueuedSaveCount(), { wrapper })
    expect(result.current).toBe(0)

    act(() => {
      onlineManager.setOnline(false)
      void queryClient
        .getMutationCache()
        .build(queryClient, { mutationFn: () => Promise.resolve() })
        .execute(undefined)
    })
    await waitFor(() => {
      expect(result.current).toBe(1)
    })

    act(() => {
      onlineManager.setOnline(true)
    })
    await waitFor(() => {
      expect(result.current).toBe(0)
    })
  })

  it('does not count a save in flight while online', async () => {
    const { queryClient, wrapper } = createQueryWrapper()
    const { result } = renderHook(() => useQueuedSaveCount(), { wrapper })
    act(() => {
      void queryClient
        .getMutationCache()
        .build(queryClient, { mutationFn: () => new Promise<void>(() => undefined) })
        .execute(undefined)
    })
    await waitFor(() => {
      expect(queryClient.isMutating()).toBe(1)
    })
    expect(result.current).toBe(0)
  })
})
