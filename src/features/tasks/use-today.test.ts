import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useToday } from '@/features/tasks/use-today'

/** Start of a local day in August 2026, as useToday reports it. */
const august = (day: number) => new Date(2026, 7, day).getTime()

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
  vi.setSystemTime(new Date(2026, 7, 6, 23, 59, 0))
})

afterEach(() => {
  vi.useRealTimers()
})

describe('useToday', () => {
  it('returns the start of the current local day', () => {
    const { result } = renderHook(() => useToday())
    expect(result.current).toBe(august(6))
  })

  it('moves to the next day just after midnight, and again a day later', () => {
    const { result } = renderHook(() => useToday())

    act(() => {
      vi.advanceTimersByTime(61_000)
    })
    expect(result.current).toBe(august(7))

    act(() => {
      vi.advanceTimersByTime(86_400_000)
    })
    expect(result.current).toBe(august(8))
  })

  it('re-checks the day when the page becomes visible again', () => {
    const { result } = renderHook(() => useToday())
    // The clock jumps as after a night asleep, without the timer firing.
    vi.setSystemTime(new Date(2026, 7, 7, 8, 0))

    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(result.current).toBe(august(7))
  })

  it('shares one timer between users and stops it with the last one', () => {
    const first = renderHook(() => useToday())
    const second = renderHook(() => useToday())
    expect(vi.getTimerCount()).toBe(1)

    first.unmount()
    expect(vi.getTimerCount()).toBe(1)
    second.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
