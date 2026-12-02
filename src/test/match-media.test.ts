import { describe, expect, it, vi } from 'vitest'
import { stubMatchMedia } from '@/test/match-media'

const DARK = '(prefers-color-scheme: dark)'
const DESKTOP = '(min-width: 1024px)'

describe('stubMatchMedia', () => {
  it('answers every query alike when given a boolean', () => {
    const { matchMedia } = stubMatchMedia(true)
    expect(window.matchMedia(DARK).matches).toBe(true)
    expect(window.matchMedia(DESKTOP).matches).toBe(true)
    expect(matchMedia.mock.calls).toEqual([[DARK], [DESKTOP]])
  })

  it('matches nothing by default', () => {
    stubMatchMedia()
    expect(window.matchMedia(DARK).matches).toBe(false)
  })

  it('decides per query when given a function', () => {
    stubMatchMedia((query) => query === DESKTOP)
    const desktop = window.matchMedia(DESKTOP)
    expect(desktop.media).toBe(DESKTOP)
    expect(desktop.matches).toBe(true)
    expect(window.matchMedia(DARK).matches).toBe(false)
  })

  it('notifies change listeners with the new answer', () => {
    const media = stubMatchMedia(false)
    const list = window.matchMedia(DARK)
    const listener = vi.fn()
    list.addEventListener('change', listener)

    media.setMatches(true)

    expect(list.matches).toBe(true)
    expect(listener).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ type: 'change', matches: true, media: DARK }),
    )
  })

  it('stays quiet for lists whose answer did not change', () => {
    const media = stubMatchMedia((query) => query === DESKTOP)
    const dark = vi.fn()
    const desktop = vi.fn()
    window.matchMedia(DARK).addEventListener('change', dark)
    window.matchMedia(DESKTOP).addEventListener('change', desktop)

    media.setMatches((query) => query === DESKTOP || query === DARK)
    media.setMatches((query) => query === DESKTOP || query === DARK)

    expect(dark).toHaveBeenCalledOnce()
    expect(desktop).not.toHaveBeenCalled()
  })

  it('also calls onchange', () => {
    const media = stubMatchMedia(false)
    const list = window.matchMedia(DARK)
    const onchange = vi.fn()
    list.onchange = onchange

    media.setMatches(true)

    expect(onchange).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ matches: true }))
  })

  it('counts attached listeners so a test can check the cleanup', () => {
    const media = stubMatchMedia(false)
    const listener = vi.fn()
    const list = window.matchMedia(DARK)
    list.addEventListener('change', listener)
    list.addEventListener('change', listener)
    window.matchMedia(DESKTOP).addEventListener('change', vi.fn())
    expect(media.listenerCount()).toBe(2)

    list.removeEventListener('change', listener)
    media.setMatches(true)

    expect(media.listenerCount()).toBe(1)
    expect(listener).not.toHaveBeenCalled()
  })

  it('stops counting a once listener after it has run', () => {
    const media = stubMatchMedia(false)
    const listener = vi.fn()
    window.matchMedia(DARK).addEventListener('change', listener, { once: true })
    expect(media.listenerCount()).toBe(1)

    media.setMatches(true)
    media.setMatches(false)

    expect(listener).toHaveBeenCalledOnce()
    expect(media.listenerCount()).toBe(0)
  })

  it('stops counting a listener when its abort signal fires', () => {
    const media = stubMatchMedia(false)
    const controller = new AbortController()
    const listener = vi.fn()
    window.matchMedia(DARK).addEventListener('change', listener, { signal: controller.signal })
    expect(media.listenerCount()).toBe(1)

    controller.abort()
    media.setMatches(true)

    expect(media.listenerCount()).toBe(0)
    expect(listener).not.toHaveBeenCalled()
  })

  it('ignores a listener added with an already aborted signal', () => {
    const media = stubMatchMedia(false)
    window.matchMedia(DARK).addEventListener('change', vi.fn(), { signal: AbortSignal.abort() })
    expect(media.listenerCount()).toBe(0)
  })

  it('keeps a listener re-added after an earlier signal registration was removed', () => {
    const media = stubMatchMedia(false)
    const list = window.matchMedia(DARK)
    const controller = new AbortController()
    const listener = vi.fn()
    list.addEventListener('change', listener, { signal: controller.signal })
    list.removeEventListener('change', listener)
    list.addEventListener('change', listener)

    controller.abort()
    media.setMatches(true)

    expect(media.listenerCount()).toBe(1)
    expect(listener).toHaveBeenCalledOnce()
  })
})
