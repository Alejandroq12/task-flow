import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ThemeSettings } from '@/features/settings/ThemeSettings'
import { setThemePreference, watchTheme } from '@/lib/theme'

beforeEach(() => {
  // The preference lives in module state; start every test from the default.
  setThemePreference('dark')
  localStorage.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
  delete document.documentElement.dataset.theme
})

/** Stands in for `matchMedia('(prefers-color-scheme: dark)')`; flip it with the returned function. */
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
  return (nextPrefersDark: boolean) => {
    media.matches = nextPrefersDark
    for (const listener of listeners) listener()
  }
}

describe('ThemeSettings', () => {
  it('offers the three themes with the saved one selected', () => {
    render(<ThemeSettings />)
    expect(screen.getByRole('region', { name: 'Appearance' })).toBeInTheDocument()
    const group = screen.getByRole('group', { name: 'Theme' })
    expect(group).toHaveAccessibleDescription(/saved on this device/i)
    expect(screen.getByRole('radio', { name: 'Light' })).not.toBeChecked()
    expect(screen.getByRole('radio', { name: 'Dark' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'System' })).not.toBeChecked()
  })

  it('applies and saves a theme picked with the mouse', async () => {
    const user = userEvent.setup()
    render(<ThemeSettings />)
    await user.click(screen.getByRole('radio', { name: 'Light' }))
    expect(screen.getByRole('radio', { name: 'Light' })).toBeChecked()
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(localStorage.getItem('task-flow:theme')).toBe('light')
  })

  it('moves between themes with the arrow keys', async () => {
    const user = userEvent.setup()
    render(<ThemeSettings />)
    act(() => {
      screen.getByRole('radio', { name: 'Dark' }).focus()
    })
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('radio', { name: 'System' })).toBeChecked()
    expect(localStorage.getItem('task-flow:theme')).toBe('system')
    await user.keyboard('{ArrowLeft}{ArrowLeft}')
    expect(screen.getByRole('radio', { name: 'Light' })).toBeChecked()
  })

  it('says which palette system resolves to', async () => {
    const user = userEvent.setup()
    render(<ThemeSettings />)
    const group = screen.getByRole('group', { name: 'Theme' })
    expect(group).not.toHaveAccessibleDescription(/right now/)
    await user.click(screen.getByRole('radio', { name: 'System' }))
    // jsdom has no matchMedia, so system falls back to dark.
    expect(group).toHaveAccessibleDescription(/\(dark right now\)/)
  })

  it('updates the system hint when the device switches scheme', async () => {
    const user = userEvent.setup()
    const setSystemScheme = mockColorScheme(true)
    const stopWatching = watchTheme()
    render(<ThemeSettings />)
    await user.click(screen.getByRole('radio', { name: 'System' }))
    const group = screen.getByRole('group', { name: 'Theme' })
    expect(group).toHaveAccessibleDescription(/\(dark right now\)/)

    act(() => {
      setSystemScheme(false)
    })

    expect(group).toHaveAccessibleDescription(/\(light right now\)/)
    expect(document.documentElement.dataset.theme).toBe('light')
    stopWatching()
  })

  it('reflects a preference changed elsewhere', () => {
    render(<ThemeSettings />)
    act(() => {
      setThemePreference('system')
    })
    expect(screen.getByRole('radio', { name: 'System' })).toBeChecked()
  })
})
