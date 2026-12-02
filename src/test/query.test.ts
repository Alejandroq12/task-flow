import { describe, expect, it, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createQueryWrapper, createTestQueryClient } from '@/test/query'

describe('createTestQueryClient', () => {
  it('makes a new client, and so an empty cache, on every call', () => {
    const first = createTestQueryClient()
    first.setQueryData(['tasks'], [])
    const second = createTestQueryClient()
    expect(second).not.toBe(first)
    expect(second.getQueryData(['tasks'])).toBeUndefined()
  })

  it('fails a query after its first attempt instead of retrying', async () => {
    const queryFn = vi.fn(() => Promise.reject(new Error('offline')))
    const { wrapper } = createQueryWrapper()
    const { result } = renderHook(() => useQuery({ queryKey: ['tasks'], queryFn }), { wrapper })
    await waitFor(() => {
      expect(result.current.isError).toBe(true)
    })
    expect(queryFn).toHaveBeenCalledOnce()
  })

  it('fails a mutation after its first attempt instead of retrying', async () => {
    const mutationFn = vi.fn(() => Promise.reject(new Error('offline')))
    const { wrapper } = createQueryWrapper()
    const { result } = renderHook(() => useMutation({ mutationFn }), { wrapper })
    act(() => {
      result.current.mutate()
    })
    await waitFor(() => {
      expect(result.current.isError).toBe(true)
    })
    expect(mutationFn).toHaveBeenCalledOnce()
  })
})

describe('createQueryWrapper', () => {
  it('provides the client it returns', () => {
    const { queryClient, wrapper } = createQueryWrapper()
    const { result } = renderHook(() => useQueryClient(), { wrapper })
    expect(result.current).toBe(queryClient)
  })

  it('wraps a client passed in, e.g. one seeded beforehand', () => {
    const seeded = createTestQueryClient()
    const { queryClient, wrapper } = createQueryWrapper(seeded)
    const { result } = renderHook(() => useQueryClient(), { wrapper })
    expect(queryClient).toBe(seeded)
    expect(result.current).toBe(seeded)
  })
})
