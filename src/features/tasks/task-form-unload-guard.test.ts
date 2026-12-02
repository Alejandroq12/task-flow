import { describe, expect, it } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useUnloadGuard } from '@/features/tasks/task-form-unload-guard'

/** Fires a cancelable beforeunload and reports whether it was held back. */
function unloadIsBlocked() {
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)
  return event.defaultPrevented
}

describe('useUnloadGuard', () => {
  it('holds back unloading while active', () => {
    renderHook(() => {
      useUnloadGuard(true)
    })
    expect(unloadIsBlocked()).toBe(true)
  })

  it('lets the page unload while inactive', () => {
    renderHook(() => {
      useUnloadGuard(false)
    })
    expect(unloadIsBlocked()).toBe(false)
  })

  it('stops guarding once it turns inactive or unmounts', () => {
    const { rerender, unmount } = renderHook(
      ({ active }) => {
        useUnloadGuard(active)
      },
      { initialProps: { active: true } },
    )

    rerender({ active: false })
    expect(unloadIsBlocked()).toBe(false)

    rerender({ active: true })
    unmount()
    expect(unloadIsBlocked()).toBe(false)
  })
})
