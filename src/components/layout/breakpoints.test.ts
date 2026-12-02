import { afterEach, describe, expect, it, vi } from 'vitest'
import { DESKTOP_MEDIA_QUERY, isDesktopViewport } from '@/components/layout/breakpoints'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('isDesktopViewport', () => {
  it('asks matchMedia about the lg breakpoint', () => {
    const matchMedia = vi.fn(() => ({ matches: true }))
    vi.stubGlobal('matchMedia', matchMedia)
    expect(isDesktopViewport()).toBe(true)
    expect(matchMedia).toHaveBeenCalledWith(DESKTOP_MEDIA_QUERY)
  })

  it('is false below the breakpoint', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: false })),
    )
    expect(isDesktopViewport()).toBe(false)
  })

  it('falls back to mobile where matchMedia is not callable', () => {
    vi.stubGlobal('matchMedia', undefined)
    expect(isDesktopViewport()).toBe(false)
  })
})
