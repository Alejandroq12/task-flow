import { afterEach, describe, expect, it } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { onlineManager } from '@tanstack/react-query'
import { useIsOnline } from '@/features/tasks/use-is-online'

afterEach(() => {
  onlineManager.setOnline(true)
})

describe('useIsOnline', () => {
  it('reads the state TanStack Query pauses requests on', () => {
    onlineManager.setOnline(false)
    const { result } = renderHook(() => useIsOnline())
    expect(result.current).toBe(false)
  })

  it('follows the connection as it drops and returns', () => {
    const { result } = renderHook(() => useIsOnline())
    expect(result.current).toBe(true)

    act(() => {
      onlineManager.setOnline(false)
    })
    expect(result.current).toBe(false)

    act(() => {
      onlineManager.setOnline(true)
    })
    expect(result.current).toBe(true)
  })
})
