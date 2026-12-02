import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'

// theme.ts keeps the preference in module state, so every test loads a fresh
// copy to start from what is in storage.
async function loadTheme() {
  vi.resetModules()
  return import('@/lib/theme')
}

/** Stands in for `matchMedia('(prefers-color-scheme: dark)')`; flip it with `change`. */
function mockColorScheme(prefersDark: boolean) {
  const listeners = new Set<() => void>()
  const media = {
    matches: prefersDark,
    addEventListener: (_type: string, listener: () => void) => {
      listeners.add(listener)
    },
    removeEventListener: (_type: string, listener: () => void) => {
      listeners.delete(listener)
    },
  }
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => media),
  )
  return {
    listenerCount: () => listeners.size,
    change(nextPrefersDark: boolean) {
      media.matches = nextPrefersDark
      for (const listener of listeners) listener()
    },
  }
}

const root = document.documentElement

beforeEach(() => {
  localStorage.clear()
  delete root.dataset.theme
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  document.head.querySelector('meta[name="theme-color"]')?.remove()
})

describe('resolveTheme', () => {
  it('keeps an explicit choice whatever the OS prefers', async () => {
    const { resolveTheme } = await loadTheme()
    expect(resolveTheme('light', true)).toBe('light')
    expect(resolveTheme('dark', false)).toBe('dark')
  })

  it('follows the OS for system', async () => {
    const { resolveTheme } = await loadTheme()
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
  })
})

describe('isThemePreference', () => {
  it('accepts only the offered choices', async () => {
    const { isThemePreference } = await loadTheme()
    expect(isThemePreference('system')).toBe(true)
    expect(isThemePreference('sepia')).toBe(false)
    expect(isThemePreference(null)).toBe(false)
  })
})

describe('getThemePreference', () => {
  it('defaults to dark when nothing is saved', async () => {
    const { getThemePreference } = await loadTheme()
    expect(getThemePreference()).toBe('dark')
  })

  it('reads a saved preference', async () => {
    localStorage.setItem('task-flow:theme', 'light')
    const { getThemePreference } = await loadTheme()
    expect(getThemePreference()).toBe('light')
  })

  it('ignores a saved value it does not recognise', async () => {
    localStorage.setItem('task-flow:theme', 'sepia')
    const { getThemePreference } = await loadTheme()
    expect(getThemePreference()).toBe('dark')
  })

  it('falls back to the default when storage is blocked', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError')
    })
    const { getThemePreference } = await loadTheme()
    expect(getThemePreference()).toBe('dark')
  })
})

describe('setThemePreference', () => {
  it('saves the choice and paints the page with it', async () => {
    const meta = document.createElement('meta')
    meta.name = 'theme-color'
    meta.content = '#222528'
    document.head.append(meta)
    const { getThemePreference, setThemePreference } = await loadTheme()

    setThemePreference('light')

    expect(getThemePreference()).toBe('light')
    expect(localStorage.getItem('task-flow:theme')).toBe('light')
    expect(root.dataset.theme).toBe('light')
    expect(meta.content).toBe('#eceef1')
  })

  it('resolves system from the OS setting', async () => {
    mockColorScheme(false)
    const { setThemePreference } = await loadTheme()
    setThemePreference('system')
    expect(root.dataset.theme).toBe('light')
  })

  it('still applies the choice when it cannot be saved', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError')
    })
    const { getThemePreference, setThemePreference } = await loadTheme()
    setThemePreference('light')
    expect(getThemePreference()).toBe('light')
    expect(root.dataset.theme).toBe('light')
  })
})

describe('watchTheme', () => {
  it('applies the saved preference straight away', async () => {
    localStorage.setItem('task-flow:theme', 'light')
    const { watchTheme } = await loadTheme()
    const stop = watchTheme()
    expect(root.dataset.theme).toBe('light')
    stop()
  })

  it('repaints when the OS scheme changes under system', async () => {
    const scheme = mockColorScheme(true)
    localStorage.setItem('task-flow:theme', 'system')
    const { watchTheme } = await loadTheme()
    const stop = watchTheme()
    expect(root.dataset.theme).toBe('dark')
    scheme.change(false)
    expect(root.dataset.theme).toBe('light')
    stop()
  })

  it('ignores OS changes while a theme is chosen explicitly', async () => {
    const scheme = mockColorScheme(true)
    const { watchTheme } = await loadTheme()
    const stop = watchTheme()
    scheme.change(false)
    expect(root.dataset.theme).toBe('dark')
    stop()
  })

  it('picks up a choice made in another tab', async () => {
    const { getThemePreference, watchTheme } = await loadTheme()
    const stop = watchTheme()
    localStorage.setItem('task-flow:theme', 'light')
    window.dispatchEvent(new StorageEvent('storage', { key: 'task-flow:theme', newValue: 'light' }))
    expect(getThemePreference()).toBe('light')
    expect(root.dataset.theme).toBe('light')
    stop()
  })

  it('falls back to the default when another tab clears storage', async () => {
    localStorage.setItem('task-flow:theme', 'light')
    const { getThemePreference, watchTheme } = await loadTheme()
    const stop = watchTheme()
    expect(root.dataset.theme).toBe('light')
    localStorage.clear()
    // Storage.clear() in another tab arrives as an event with a null key.
    window.dispatchEvent(new StorageEvent('storage', { key: null }))
    expect(getThemePreference()).toBe('dark')
    expect(root.dataset.theme).toBe('dark')
    stop()
  })

  it('ignores storage events for other keys', async () => {
    const { getThemePreference, watchTheme } = await loadTheme()
    const stop = watchTheme()
    localStorage.setItem('task-flow:theme', 'light')
    window.dispatchEvent(new StorageEvent('storage', { key: 'something-else', newValue: 'x' }))
    expect(getThemePreference()).toBe('dark')
    stop()
  })

  it('stops listening once cleaned up', async () => {
    const scheme = mockColorScheme(true)
    const { watchTheme } = await loadTheme()
    const stop = watchTheme()
    expect(scheme.listenerCount()).toBe(1)
    stop()
    expect(scheme.listenerCount()).toBe(0)
    localStorage.setItem('task-flow:theme', 'light')
    window.dispatchEvent(new StorageEvent('storage', { key: 'task-flow:theme', newValue: 'light' }))
    expect(root.dataset.theme).toBe('dark')
  })
})

describe('useThemePreference', () => {
  it('re-renders with a new preference', async () => {
    const { setThemePreference, useThemePreference } = await loadTheme()
    const { result } = renderHook(() => useThemePreference())
    expect(result.current).toBe('dark')
    act(() => {
      setThemePreference('system')
    })
    expect(result.current).toBe('system')
  })
})

describe('useAppliedTheme', () => {
  it('follows the OS while the preference is system', async () => {
    const scheme = mockColorScheme(true)
    localStorage.setItem('task-flow:theme', 'system')
    const { useAppliedTheme, watchTheme } = await loadTheme()
    const stop = watchTheme()
    const { result } = renderHook(() => useAppliedTheme())
    expect(result.current).toBe('dark')
    act(() => {
      scheme.change(false)
    })
    expect(result.current).toBe('light')
    stop()
  })

  it('reads an unthemed page as dark', async () => {
    const { getAppliedTheme } = await loadTheme()
    expect(getAppliedTheme()).toBe('dark')
  })
})
