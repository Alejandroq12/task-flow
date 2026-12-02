import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ThemeSettings } from '@/features/settings/ThemeSettings'
import { setThemePreference } from '@/lib/theme'

beforeEach(() => {
  // The preference lives in module state; start every test from the default.
  setThemePreference('dark')
  localStorage.clear()
})

afterEach(() => {
  delete document.documentElement.dataset.theme
})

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

  it('reflects a preference changed elsewhere', () => {
    render(<ThemeSettings />)
    act(() => {
      setThemePreference('system')
    })
    expect(screen.getByRole('radio', { name: 'System' })).toBeChecked()
  })
})
