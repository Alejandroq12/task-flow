import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { FilterDuePicker } from '@/features/tasks/filter-due-picker'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-08-06T12:00:00'))
})

afterEach(() => {
  vi.useRealTimers()
})

function renderPicker(value: string | null = null) {
  const onChange = vi.fn<(day: string | null) => void>()
  const onCancel = vi.fn<() => void>()
  render(<FilterDuePicker value={value} onChange={onChange} onCancel={onCancel} />)
  // jsdom applies no CSS, so both calendars are present: desktop first.
  const [desktop, mobile] = screen.getAllByRole('dialog', { name: 'Choose due date' })
  if (desktop === undefined || mobile === undefined) throw new Error('calendars not rendered')
  return { onChange, onCancel, desktop, mobile, user: userEvent.setup() }
}

describe('FilterDuePicker', () => {
  it('focuses today in the calendar when no day is filtered', () => {
    const { desktop } = renderPicker()
    expect(within(desktop).getByRole('button', { name: /August 6, 2026/ })).toHaveFocus()
  })

  it('focuses the filtered day when there is one', () => {
    const { desktop } = renderPicker('2026-09-14')
    expect(within(desktop).getByRole('button', { name: /September 14, 2026/ })).toHaveFocus()
  })

  it('reports a day picked in the desktop calendar straight away', async () => {
    const { desktop, onChange, user } = renderPicker()
    await user.click(within(desktop).getByRole('button', { name: /August 20, 2026/ }))
    expect(onChange).toHaveBeenCalledWith('2026-08-20')
  })

  it('clears the filter when the filtered day is picked again', async () => {
    const { desktop, onChange, user } = renderPicker('2026-08-20')
    await user.click(within(desktop).getByRole('button', { name: /August 20, 2026/ }))
    expect(onChange).toHaveBeenCalledWith(null)
  })

  it('only reports the mobile choice once OK is pressed', async () => {
    const { mobile, onChange, user } = renderPicker('2026-08-10')
    await user.click(within(mobile).getByRole('button', { name: /August 12, 2026/ }))
    expect(onChange).not.toHaveBeenCalled()

    await user.click(within(mobile).getByRole('button', { name: 'OK' }))
    expect(onChange).toHaveBeenCalledWith('2026-08-12')
  })

  it('cancels the mobile dialog without changing the filter', async () => {
    const { mobile, onChange, onCancel, user } = renderPicker('2026-08-10')
    await user.click(within(mobile).getByRole('button', { name: 'Cancel' }))
    expect(onCancel).toHaveBeenCalledOnce()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('keeps Tab inside the mobile dialog, wrapping at both ends', async () => {
    const { mobile, user } = renderPicker()
    const ok = within(mobile).getByRole('button', { name: 'OK' })
    const previous = within(mobile).getByRole('button', { name: 'Previous month' })

    ok.focus()
    await user.tab()
    expect(previous).toHaveFocus()

    await user.tab({ shift: true })
    expect(ok).toHaveFocus()
  })
})
