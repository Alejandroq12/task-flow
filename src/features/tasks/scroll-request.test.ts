import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import {
  consumeScrollRequest,
  pendingScrollTarget,
  requestScrollToTask,
  REVEAL_HIGHLIGHT_MS,
  useScrollToRequestedTask,
} from '@/features/tasks/scroll-request'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-08-06T12:00:00Z'))
})

afterEach(() => {
  // Drain any request a test left behind so it cannot leak into the next one.
  consumeScrollRequest('task-1')
  consumeScrollRequest('task-2')
  vi.useRealTimers()
})

describe('scroll requests', () => {
  it('is consumed once by the requested task', () => {
    requestScrollToTask('task-1')
    expect(consumeScrollRequest('task-1')).toBe(true)
    expect(consumeScrollRequest('task-1')).toBe(false)
  })

  it('ignores other tasks and keeps the request for the right one', () => {
    requestScrollToTask('task-1')
    expect(consumeScrollRequest('task-2')).toBe(false)
    expect(consumeScrollRequest('task-1')).toBe(true)
  })

  it('keeps only the latest request', () => {
    requestScrollToTask('task-1')
    requestScrollToTask('task-2')
    expect(consumeScrollRequest('task-1')).toBe(false)
    expect(consumeScrollRequest('task-2')).toBe(true)
  })

  it('lapses when the card takes too long to appear', () => {
    requestScrollToTask('task-1')
    vi.setSystemTime(new Date('2026-08-06T12:00:11Z'))
    expect(consumeScrollRequest('task-1')).toBe(false)
  })
})

describe('pendingScrollTarget', () => {
  it('names the requested task without consuming the request', () => {
    expect(pendingScrollTarget()).toBeNull()
    requestScrollToTask('task-1')
    expect(pendingScrollTarget()).toBe('task-1')
    expect(pendingScrollTarget()).toBe('task-1')
    expect(consumeScrollRequest('task-1')).toBe(true)
    expect(pendingScrollTarget()).toBeNull()
  })

  it('ignores a request that has lapsed', () => {
    requestScrollToTask('task-1')
    vi.setSystemTime(new Date('2026-08-06T12:00:11Z'))
    expect(pendingScrollTarget()).toBeNull()
  })
})

describe('useScrollToRequestedTask', () => {
  /** An element whose scrollIntoView calls are recorded (jsdom does not scroll). */
  function trackedElement() {
    const element = document.createElement('div')
    const scrollIntoView = vi.fn()
    element.scrollIntoView = scrollIntoView
    return { ref: { current: element }, scrollIntoView }
  }

  it('centres the element of the requested task and consumes the request', () => {
    const { ref, scrollIntoView } = trackedElement()
    requestScrollToTask('task-1')
    renderHook(() => {
      useScrollToRequestedTask('task-1', ref)
    })
    expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({ block: 'center', inline: 'nearest' })
    expect(pendingScrollTarget()).toBeNull()
  })

  it('leaves other tasks alone and keeps the request for the right one', () => {
    const { ref, scrollIntoView } = trackedElement()
    requestScrollToTask('task-1')
    renderHook(() => {
      useScrollToRequestedTask('task-2', ref)
    })
    expect(scrollIntoView).not.toHaveBeenCalled()
    expect(pendingScrollTarget()).toBe('task-1')
  })

  it('marks the revealed element for a moment', () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout'] })
    const { ref } = trackedElement()
    requestScrollToTask('task-1')
    renderHook(() => {
      useScrollToRequestedTask('task-1', ref)
    })
    expect(ref.current).toHaveAttribute('data-revealed')

    vi.advanceTimersByTime(REVEAL_HIGHLIGHT_MS - 1)
    expect(ref.current).toHaveAttribute('data-revealed')
    vi.advanceTimersByTime(1)
    expect(ref.current).not.toHaveAttribute('data-revealed')
  })

  it('does not mark elements of other tasks', () => {
    const { ref } = trackedElement()
    requestScrollToTask('task-1')
    renderHook(() => {
      useScrollToRequestedTask('task-2', ref)
    })
    expect(ref.current).not.toHaveAttribute('data-revealed')
  })

  it('scrolls only once across re-renders', () => {
    const { ref, scrollIntoView } = trackedElement()
    requestScrollToTask('task-1')
    const { rerender } = renderHook(() => {
      useScrollToRequestedTask('task-1', ref)
    })
    rerender()
    expect(scrollIntoView).toHaveBeenCalledOnce()
  })
})
