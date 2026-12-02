import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DatePicker, DatePickerDialog } from '@/features/tasks/DatePicker'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-08-06T12:00:00'))
})

afterEach(() => {
  vi.useRealTimers()
})

const day = (name: string) => screen.getByRole('button', { name })

describe('DatePicker', () => {
  it('labels days in full and marks the selected day and today', () => {
    render(<DatePicker value="2026-08-10" onSelect={vi.fn()} />)
    expect(day('Monday, August 10, 2026')).toHaveAttribute('aria-pressed', 'true')
    expect(day('Thursday, August 6, 2026')).toHaveAttribute('aria-current', 'date')
    expect(day('Thursday, August 6, 2026')).toHaveAttribute('aria-pressed', 'false')
  })

  it('marks a selected today as both current and pressed', () => {
    render(<DatePicker value="2026-08-06" onSelect={vi.fn()} />)
    const today = day('Thursday, August 6, 2026')
    expect(today).toHaveAttribute('aria-current', 'date')
    expect(today).toHaveAttribute('aria-pressed', 'true')
  })

  it('exposes the month as a grid with named weekday columns', () => {
    render(<DatePicker value="" onSelect={vi.fn()} />)
    const grid = screen.getByRole('grid', { name: 'Aug 2026' })
    const headers = within(grid).getAllByRole('columnheader')
    expect(headers.map((header) => header.getAttribute('aria-label'))).toEqual([
      'Sunday',
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      'Saturday',
    ])
    // A weekday row plus six weeks.
    expect(within(grid).getAllByRole('row')).toHaveLength(7)
  })

  it('reports the clicked day', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    render(<DatePicker value="" onSelect={onSelect} />)
    await user.click(day('Wednesday, August 12, 2026'))
    expect(onSelect).toHaveBeenCalledWith('2026-08-12')
  })

  it('keeps only the selected day in the Tab order', () => {
    const { container } = render(<DatePicker value="2026-08-10" onSelect={vi.fn()} />)
    const tabbable = container.querySelectorAll('[data-iso][tabindex="0"]')
    expect(tabbable).toHaveLength(1)
    expect(tabbable[0]).toBe(day('Monday, August 10, 2026'))
  })

  it('moves between days with the arrow keys', async () => {
    const user = userEvent.setup()
    render(<DatePicker value="2026-08-10" onSelect={vi.fn()} />)
    day('Monday, August 10, 2026').focus()

    await user.keyboard('{ArrowRight}')
    expect(day('Tuesday, August 11, 2026')).toHaveFocus()

    await user.keyboard('{ArrowDown}')
    expect(day('Tuesday, August 18, 2026')).toHaveFocus()

    await user.keyboard('{Home}')
    expect(day('Sunday, August 16, 2026')).toHaveFocus()
  })

  it('leaves modified arrow keys to the browser', async () => {
    const user = userEvent.setup()
    render(<DatePicker value="2026-08-10" onSelect={vi.fn()} />)
    day('Monday, August 10, 2026').focus()

    await user.keyboard('{Alt>}{ArrowRight}{/Alt}')
    expect(day('Monday, August 10, 2026')).toHaveFocus()
  })

  it('pages to the next month and keeps focus on the target day', async () => {
    const user = userEvent.setup()
    render(<DatePicker value="2026-08-10" onSelect={vi.fn()} />)
    day('Monday, August 10, 2026').focus()

    await user.keyboard('{PageDown}')
    expect(screen.getByText('Sep 2026')).toBeInTheDocument()
    expect(day('Thursday, September 10, 2026')).toHaveFocus()
  })

  it('clamps month paging to the end of shorter months', async () => {
    const user = userEvent.setup()
    render(<DatePicker value="2026-01-31" onSelect={vi.fn()} />)
    day('Saturday, January 31, 2026').focus()

    await user.keyboard('{PageDown}')
    expect(day('Saturday, February 28, 2026')).toHaveFocus()
  })

  it('brings the current month back into view when Today is pressed', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    render(<DatePicker value="" onSelect={onSelect} />)

    await user.click(screen.getByRole('button', { name: 'Next month' }))
    expect(screen.getByText('Sep 2026')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Today' }))

    expect(onSelect).toHaveBeenCalledWith('2026-08-06')
    expect(screen.getByText('Aug 2026')).toBeInTheDocument()
  })

  it('offers Tomorrow and Next week as quick picks', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    render(<DatePicker value="" onSelect={onSelect} />)

    await user.click(screen.getByRole('button', { name: 'Tomorrow' }))
    expect(onSelect).toHaveBeenLastCalledWith('2026-08-07')
    await user.click(screen.getByRole('button', { name: 'Next week' }))
    expect(onSelect).toHaveBeenLastCalledWith('2026-08-13')
  })

  it('groups the quick picks under one label', () => {
    render(<DatePicker value="" onSelect={vi.fn()} />)
    const group = screen.getByRole('group', { name: 'Quick picks' })
    expect(
      within(group)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['Today', 'Tomorrow', 'Next week'])
  })

  it('describes each quick pick with the day it chooses', () => {
    render(<DatePicker value="" onSelect={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Tomorrow' })).toHaveAccessibleDescription(
      'Friday, August 7, 2026',
    )
  })

  it('brings a quick pick in the next month into view', async () => {
    vi.setSystemTime(new Date('2026-08-28T12:00:00'))
    const user = userEvent.setup()
    render(<DatePicker value="" onSelect={vi.fn()} />)

    await user.click(screen.getByRole('button', { name: 'Next week' }))
    expect(screen.getByText('Sep 2026')).toBeInTheDocument()
  })

  it('shows and navigates a first-century value without jumping to the 1900s', async () => {
    const user = userEvent.setup()
    const { container } = render(<DatePicker value="0050-08-10" onSelect={vi.fn()} />)
    expect(screen.getByRole('grid', { name: 'Aug 50' })).toBeInTheDocument()
    const tabbable = container.querySelectorAll<HTMLElement>('[data-iso][tabindex="0"]')
    expect(tabbable).toHaveLength(1)
    expect(tabbable[0]).toHaveAttribute('data-iso', '0050-08-10')

    tabbable[0]?.focus()
    await user.keyboard('{PageDown}')
    expect(screen.getByRole('grid', { name: 'Sep 50' })).toBeInTheDocument()
    expect(document.activeElement).toHaveAttribute('data-iso', '0050-09-10')
  })

  it('opens on the current month when the value is malformed', () => {
    render(<DatePicker value="not-a-date" onSelect={vi.fn()} />)
    expect(screen.getByText('Aug 2026')).toBeInTheDocument()
  })
})

describe('DatePicker navigation', () => {
  const tabStops = (container: HTMLElement) =>
    container.querySelectorAll('[data-iso][tabindex="0"]')

  it('moves to the end of the week with End and up a week with ArrowUp', async () => {
    const user = userEvent.setup()
    render(<DatePicker value="2026-08-10" onSelect={vi.fn()} />)
    day('Monday, August 10, 2026').focus()

    await user.keyboard('{End}')
    expect(day('Saturday, August 15, 2026')).toHaveFocus()
    await user.keyboard('{ArrowUp}')
    expect(day('Saturday, August 8, 2026')).toHaveFocus()
  })

  it('leaves the month with ArrowLeft from its first day', async () => {
    const user = userEvent.setup()
    render(<DatePicker value="2026-08-01" onSelect={vi.fn()} />)
    day('Saturday, August 1, 2026').focus()

    await user.keyboard('{ArrowLeft}')
    expect(screen.getByText('Jul 2026')).toBeInTheDocument()
    expect(day('Friday, July 31, 2026')).toHaveFocus()
  })

  it('pages by year with Shift+PageUp and the year buttons', async () => {
    const user = userEvent.setup()
    render(<DatePicker value="2026-08-10" onSelect={vi.fn()} />)
    day('Monday, August 10, 2026').focus()

    await user.keyboard('{Shift>}{PageUp}{/Shift}')
    expect(screen.getByText('Aug 2025')).toBeInTheDocument()
    expect(day('Sunday, August 10, 2025')).toHaveFocus()

    await user.click(screen.getByRole('button', { name: 'Next year' }))
    expect(screen.getByText('Aug 2026')).toBeInTheDocument()
  })

  it('puts today in the Tab order when nothing is selected', () => {
    const { container } = render(<DatePicker value="" onSelect={vi.fn()} />)
    expect(tabStops(container)).toHaveLength(1)
    expect(tabStops(container)[0]).toBe(day('Thursday, August 6, 2026'))
  })

  it('falls back to the first of the month when no preferred day is in view', async () => {
    const user = userEvent.setup()
    const { container } = render(<DatePicker value="" onSelect={vi.fn()} />)

    await user.click(screen.getByRole('button', { name: 'Next month' }))
    expect(tabStops(container)).toHaveLength(1)
    expect(tabStops(container)[0]).toBe(day('Tuesday, September 1, 2026'))
  })

  it('keeps the last focused day as the tab stop', async () => {
    const user = userEvent.setup()
    const { container } = render(<DatePicker value="2026-08-10" onSelect={vi.fn()} />)
    day('Monday, August 10, 2026').focus()

    await user.keyboard('{ArrowRight}')
    expect(tabStops(container)).toHaveLength(1)
    expect(tabStops(container)[0]).toBe(day('Tuesday, August 11, 2026'))
  })

  it('selects the focused day with Enter or Space', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    render(<DatePicker value="2026-08-10" onSelect={onSelect} />)
    day('Monday, August 10, 2026').focus()

    await user.keyboard('{ArrowRight}{Enter}')
    expect(onSelect).toHaveBeenLastCalledWith('2026-08-11')
    await user.keyboard('{ArrowRight}[Space]')
    expect(onSelect).toHaveBeenLastCalledWith('2026-08-12')
  })

  it('leaves the month with Home when the week starts in the previous one', async () => {
    const user = userEvent.setup()
    render(<DatePicker value="2026-08-01" onSelect={vi.fn()} />)
    day('Saturday, August 1, 2026').focus()

    await user.keyboard('{Home}')
    expect(screen.getByRole('grid', { name: 'Jul 2026' })).toBeInTheDocument()
    expect(day('Sunday, July 26, 2026')).toHaveFocus()
  })

  it('leaves the month with End when the week ends in the next one', async () => {
    const user = userEvent.setup()
    render(<DatePicker value="2026-08-31" onSelect={vi.fn()} />)
    day('Monday, August 31, 2026').focus()

    await user.keyboard('{End}')
    expect(screen.getByRole('grid', { name: 'Sep 2026' })).toBeInTheDocument()
    expect(day('Saturday, September 5, 2026')).toHaveFocus()
  })

  it('reports a day shown from the neighbouring month', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    render(<DatePicker value="" onSelect={onSelect} />)

    await user.click(day('Saturday, September 5, 2026'))
    expect(onSelect).toHaveBeenCalledWith('2026-09-05')
  })

  it('brings a clicked day from the next month into view, keeping focus on it', async () => {
    const user = userEvent.setup()
    // A caller that keeps the picker open after a pick.
    function KeptOpen() {
      const [value, setValue] = useState('')
      return <DatePicker value={value} onSelect={setValue} />
    }
    render(<KeptOpen />)

    await user.click(day('Saturday, September 5, 2026'))
    expect(screen.getByRole('grid', { name: 'Sep 2026' })).toBeInTheDocument()
    const picked = day('Saturday, September 5, 2026')
    expect(picked).toHaveAttribute('aria-pressed', 'true')
    expect(picked).toHaveFocus()
  })
})

describe('DatePicker bounds', () => {
  it('disables days and quick picks outside min and max', () => {
    render(<DatePicker value="" min="2026-08-06" max="2026-08-10" onSelect={vi.fn()} />)
    expect(day('Wednesday, August 5, 2026')).toBeDisabled()
    expect(day('Thursday, August 6, 2026')).toBeEnabled()
    expect(day('Monday, August 10, 2026')).toBeEnabled()
    expect(day('Tuesday, August 11, 2026')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Tomorrow' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Next week' })).toBeDisabled()
  })

  it('stops paging once no month further on has a selectable day', () => {
    render(<DatePicker value="" min="2026-08-06" max="2026-09-01" onSelect={vi.fn()} />)
    const nav = (name: string) => screen.getByRole('button', { name })
    expect(nav('Previous month')).toHaveAttribute('aria-disabled', 'true')
    expect(nav('Previous year')).toHaveAttribute('aria-disabled', 'true')
    expect(nav('Next month')).toHaveAttribute('aria-disabled', 'false')
    expect(nav('Next year')).toHaveAttribute('aria-disabled', 'false')
  })

  it('lands a year arrow on the last allowed month', async () => {
    const user = userEvent.setup()
    render(<DatePicker value="" min="2026-08-06" max="2027-03-01" onSelect={vi.fn()} />)
    const nextYear = screen.getByRole('button', { name: 'Next year' })

    await user.click(nextYear)
    expect(screen.getByText('Mar 2027')).toBeInTheDocument()
    expect(nextYear).toHaveAttribute('aria-disabled', 'true')

    // A year back from March 2027 is before min, so it stops on August 2026.
    await user.click(screen.getByRole('button', { name: 'Previous year' }))
    expect(screen.getByText('Aug 2026')).toBeInTheDocument()
  })

  it('keeps focus on a paging button once it reaches the last allowed month', async () => {
    const user = userEvent.setup()
    render(<DatePicker value="" min="2026-08-06" max="2026-09-01" onSelect={vi.fn()} />)
    const next = screen.getByRole('button', { name: 'Next month' })

    await user.click(next)
    expect(screen.getByText('Sep 2026')).toBeInTheDocument()
    expect(next).toHaveAttribute('aria-disabled', 'true')
    expect(next).toHaveFocus()

    await user.click(next)
    expect(screen.getByText('Sep 2026')).toBeInTheDocument()
  })

  it('keeps keyboard focus inside the bounds', async () => {
    const user = userEvent.setup()
    render(<DatePicker value="2026-08-08" min="2026-08-06" max="2026-08-10" onSelect={vi.fn()} />)
    day('Saturday, August 8, 2026').focus()

    await user.keyboard('{ArrowDown}')
    expect(day('Monday, August 10, 2026')).toHaveFocus()
    await user.keyboard('{PageUp}')
    expect(day('Thursday, August 6, 2026')).toHaveFocus()
    expect(screen.getByText('Aug 2026')).toBeInTheDocument()
  })

  it('opens on the nearest allowed month when the value is out of range', async () => {
    const user = userEvent.setup()
    render(<DatePicker value="2026-01-10" min="2026-08-01" onSelect={vi.fn()} />)
    expect(screen.getByText('Aug 2026')).toBeInTheDocument()

    const next = screen.getByRole('button', { name: 'Next month' })
    expect(next).toHaveAttribute('aria-disabled', 'false')
    await user.click(next)
    expect(screen.getByText('Sep 2026')).toBeInTheDocument()
  })

  it('puts the first selectable day in the Tab order when today is out of range', () => {
    const { container } = render(<DatePicker value="" min="2026-09-15" onSelect={vi.fn()} />)
    expect(screen.getByText('Sep 2026')).toBeInTheDocument()
    const tabbable = container.querySelectorAll('[data-iso][tabindex="0"]')
    expect(tabbable).toHaveLength(1)
    expect(tabbable[0]).toBe(day('Tuesday, September 15, 2026'))
  })
})

describe('DatePickerDialog', () => {
  it('lays out only the weeks the month touches as a labelled grid', () => {
    render(<DatePickerDialog value="2026-02-10" onCancel={vi.fn()} onConfirm={vi.fn()} />)
    const grid = screen.getByRole('grid', { name: 'February 2026' })
    // February 2026 fills exactly four weeks, under one weekday row.
    expect(within(grid).getAllByRole('row')).toHaveLength(5)
    expect(within(grid).getAllByRole('columnheader')[0]).toHaveAttribute('aria-label', 'Sunday')
  })

  it('confirms the day picked before pressing OK', async () => {
    const user = userEvent.setup()
    const onConfirm = vi.fn()
    render(<DatePickerDialog value="2026-08-10" onCancel={vi.fn()} onConfirm={onConfirm} />)

    await user.click(day('Wednesday, August 12, 2026'))
    expect(onConfirm).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'OK' }))
    expect(onConfirm).toHaveBeenCalledWith('2026-08-12')
  })

  it('stages a quick pick and shows its month until OK confirms it', async () => {
    vi.setSystemTime(new Date('2026-08-28T12:00:00'))
    const user = userEvent.setup()
    const onConfirm = vi.fn()
    render(<DatePickerDialog value="" onCancel={vi.fn()} onConfirm={onConfirm} />)

    await user.click(screen.getByRole('button', { name: 'Next week' }))
    expect(onConfirm).not.toHaveBeenCalled()
    expect(screen.getByRole('grid', { name: 'September 2026' })).toBeInTheDocument()
    expect(day('Friday, September 4, 2026')).toHaveAttribute('aria-pressed', 'true')

    await user.click(screen.getByRole('button', { name: 'OK' }))
    expect(onConfirm).toHaveBeenCalledWith('2026-09-04')
  })

  it('starts on the nearest allowed day when today is before min', async () => {
    const user = userEvent.setup()
    const onConfirm = vi.fn()
    render(<DatePickerDialog value="" min="2026-09-15" onCancel={vi.fn()} onConfirm={onConfirm} />)
    expect(screen.getByRole('grid', { name: 'September 2026' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Previous month' })).toHaveAttribute(
      'aria-disabled',
      'true',
    )

    await user.click(screen.getByRole('button', { name: 'OK' }))
    expect(onConfirm).toHaveBeenCalledWith('2026-09-15')
  })

  it('stages the nearest allowed day when the value is out of range', async () => {
    const user = userEvent.setup()
    const onConfirm = vi.fn()
    render(
      <DatePickerDialog
        value="2026-12-24"
        max="2026-10-31"
        onCancel={vi.fn()}
        onConfirm={onConfirm}
      />,
    )
    expect(screen.getByRole('grid', { name: 'October 2026' })).toBeInTheDocument()
    expect(day('Saturday, October 31, 2026')).toHaveAttribute('aria-pressed', 'true')

    await user.click(screen.getByRole('button', { name: 'OK' }))
    expect(onConfirm).toHaveBeenCalledWith('2026-10-31')
  })

  it('shows the staged day in the headline', async () => {
    const user = userEvent.setup()
    render(<DatePickerDialog value="2026-08-10" onCancel={vi.fn()} onConfirm={vi.fn()} />)
    expect(screen.getByText('Mon, Aug 10')).toBeInTheDocument()

    await user.click(day('Wednesday, August 12, 2026'))
    expect(screen.getByText('Wed, Aug 12')).toBeInTheDocument()
  })

  it('announces the staged day when a quick pick changes it', async () => {
    const user = userEvent.setup()
    render(<DatePickerDialog value="2026-08-10" onCancel={vi.fn()} onConfirm={vi.fn()} />)

    await user.click(screen.getByRole('button', { name: 'Tomorrow' }))
    const headline = screen.getByText('Fri, Aug 7')
    expect(headline.closest('[aria-live="polite"]')).toHaveAttribute('aria-atomic', 'true')
  })

  it('reads the staged day out in full rather than as the abbreviated headline', async () => {
    const user = userEvent.setup()
    render(<DatePickerDialog value="2026-08-10" onCancel={vi.fn()} onConfirm={vi.fn()} />)
    const region = screen.getByText('Mon, Aug 10').closest('[aria-live="polite"]')

    await user.click(screen.getByRole('button', { name: 'Tomorrow' }))
    const spoken = screen.getByText('Friday, August 7, 2026')
    expect(region).toContainElement(spoken)
    expect(spoken).toHaveClass('sr-only')
    expect(screen.getByText('Fri, Aug 7')).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByText('2026')).toHaveAttribute('aria-hidden', 'true')
  })

  it('starts on today when there is no value', async () => {
    const user = userEvent.setup()
    const onConfirm = vi.fn()
    render(<DatePickerDialog value="" onCancel={vi.fn()} onConfirm={onConfirm} />)
    expect(day('Thursday, August 6, 2026')).toHaveAttribute('aria-pressed', 'true')

    await user.click(screen.getByRole('button', { name: 'OK' }))
    expect(onConfirm).toHaveBeenCalledWith('2026-08-06')
  })

  it('starts on today when the value is an impossible day', () => {
    render(<DatePickerDialog value="2026-02-31" onCancel={vi.fn()} onConfirm={vi.fn()} />)
    expect(screen.getByRole('grid', { name: 'August 2026' })).toBeInTheDocument()
  })

  it('renders only the days of the month on show', () => {
    render(<DatePickerDialog value="2026-08-10" onCancel={vi.fn()} onConfirm={vi.fn()} />)
    expect(screen.queryByRole('button', { name: 'Friday, July 31, 2026' })).not.toBeInTheDocument()
    expect(day('Saturday, August 1, 2026')).toBeInTheDocument()
  })

  it('moves between days with the keyboard and stages the day with Enter', async () => {
    const user = userEvent.setup()
    const onConfirm = vi.fn()
    render(<DatePickerDialog value="2026-08-31" onCancel={vi.fn()} onConfirm={onConfirm} />)
    day('Monday, August 31, 2026').focus()

    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('grid', { name: 'September 2026' })).toBeInTheDocument()
    expect(day('Tuesday, September 1, 2026')).toHaveFocus()

    await user.keyboard('{Enter}')
    await user.click(screen.getByRole('button', { name: 'OK' }))
    expect(onConfirm).toHaveBeenCalledWith('2026-09-01')
  })

  it('leaves the value alone on Cancel', async () => {
    const user = userEvent.setup()
    const onCancel = vi.fn()
    const onConfirm = vi.fn()
    render(<DatePickerDialog value="2026-08-10" onCancel={onCancel} onConfirm={onConfirm} />)

    await user.click(day('Wednesday, August 12, 2026'))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onCancel).toHaveBeenCalledOnce()
    expect(onConfirm).not.toHaveBeenCalled()
  })
})

describe('DatePickerDialog navigation', () => {
  it('pages months with the arrows and keeps the staged day', async () => {
    const user = userEvent.setup()
    const onConfirm = vi.fn()
    render(<DatePickerDialog value="2026-08-10" onCancel={vi.fn()} onConfirm={onConfirm} />)

    await user.click(screen.getByRole('button', { name: 'Previous month' }))
    expect(screen.getByRole('grid', { name: 'July 2026' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Next month' }))
    await user.click(screen.getByRole('button', { name: 'Next month' }))
    expect(screen.getByRole('grid', { name: 'September 2026' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'OK' }))
    expect(onConfirm).toHaveBeenCalledWith('2026-08-10')
  })

  it('keeps keyboard moves inside min and max', async () => {
    const user = userEvent.setup()
    render(
      <DatePickerDialog
        value="2026-08-08"
        min="2026-08-06"
        max="2026-08-10"
        onCancel={vi.fn()}
        onConfirm={vi.fn()}
      />,
    )
    day('Saturday, August 8, 2026').focus()

    await user.keyboard('{ArrowDown}')
    expect(day('Monday, August 10, 2026')).toHaveFocus()
    await user.keyboard('{ArrowUp}')
    expect(day('Thursday, August 6, 2026')).toHaveFocus()
  })

  it('disables quick picks outside the range', () => {
    render(<DatePickerDialog value="" min="2026-08-07" onCancel={vi.fn()} onConfirm={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Today' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Tomorrow' })).toBeEnabled()
  })

  it('pages by year with Shift+PageDown and shows the staged year', async () => {
    const user = userEvent.setup()
    render(<DatePickerDialog value="2026-08-10" onCancel={vi.fn()} onConfirm={vi.fn()} />)
    day('Monday, August 10, 2026').focus()

    await user.keyboard('{Shift>}{PageDown}{/Shift}')
    expect(screen.getByRole('grid', { name: 'August 2027' })).toBeInTheDocument()
    expect(day('Tuesday, August 10, 2027')).toHaveFocus()

    await user.keyboard('{Enter}')
    expect(screen.getByText('2027')).toBeInTheDocument()
    expect(screen.getByText('Tue, Aug 10')).toBeInTheDocument()
  })

  it('pages to the neighbouring month with Home and End, which it does not show', async () => {
    const user = userEvent.setup()
    render(<DatePickerDialog value="2026-08-01" onCancel={vi.fn()} onConfirm={vi.fn()} />)
    day('Saturday, August 1, 2026').focus()

    await user.keyboard('{Home}')
    expect(screen.getByRole('grid', { name: 'July 2026' })).toBeInTheDocument()
    expect(day('Sunday, July 26, 2026')).toHaveFocus()

    await user.keyboard('{End}')
    expect(screen.getByRole('grid', { name: 'August 2026' })).toBeInTheDocument()
    expect(day('Saturday, August 1, 2026')).toHaveFocus()
  })

  it('clamps PageUp to the end of a shorter month', async () => {
    const user = userEvent.setup()
    render(<DatePickerDialog value="2026-03-31" onCancel={vi.fn()} onConfirm={vi.fn()} />)
    day('Tuesday, March 31, 2026').focus()

    await user.keyboard('{PageUp}')
    expect(screen.getByRole('grid', { name: 'February 2026' })).toBeInTheDocument()
    expect(day('Saturday, February 28, 2026')).toHaveFocus()
  })

  it('focuses a fresh day button when paging lands on the same cell', async () => {
    const user = userEvent.setup()
    render(<DatePickerDialog value="2026-02-01" onCancel={vi.fn()} onConfirm={vi.fn()} />)
    const february = day('Sunday, February 1, 2026')
    february.focus()

    // February 1 and March 1, 2026 both open their month on a Sunday.
    await user.keyboard('{PageDown}')
    const march = day('Sunday, March 1, 2026')
    expect(march).toHaveFocus()
    expect(march).not.toBe(february)
  })

  it('moves the tab stop to the day picked last', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <DatePickerDialog value="2026-08-10" onCancel={vi.fn()} onConfirm={vi.fn()} />,
    )
    const tabStops = () => container.querySelectorAll('[data-iso][tabindex="0"]')
    expect(tabStops()).toHaveLength(1)
    expect(tabStops()[0]).toBe(day('Monday, August 10, 2026'))

    await user.click(day('Wednesday, August 12, 2026'))
    expect(tabStops()).toHaveLength(1)
    expect(tabStops()[0]).toBe(day('Wednesday, August 12, 2026'))
  })

  it('hands the tab stop to a quick pick over the day moved to last', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <DatePickerDialog value="2026-08-10" onCancel={vi.fn()} onConfirm={vi.fn()} />,
    )
    const tabStops = () => container.querySelectorAll('[data-iso][tabindex="0"]')
    day('Monday, August 10, 2026').focus()
    await user.keyboard('{ArrowRight}')
    expect(tabStops()[0]).toBe(day('Tuesday, August 11, 2026'))

    await user.click(screen.getByRole('button', { name: 'Tomorrow' }))
    expect(tabStops()).toHaveLength(1)
    expect(tabStops()[0]).toBe(day('Friday, August 7, 2026'))
  })
})
