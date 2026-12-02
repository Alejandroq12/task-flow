import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DueDateField, EstimateField } from '@/features/tasks/task-form-fields'

/** Open-state props for a field rendered open, with spies for its callbacks. */
function menuProps() {
  return { className: '', isOpen: true, onToggle: vi.fn(), onClose: vi.fn() }
}

describe('EstimateField', () => {
  it('offers every estimate, marking the current one', () => {
    render(<EstimateField {...menuProps()} triggerId="estimate" value="ONE" onChange={vi.fn()} />)

    const menu = screen.getByRole('group', { name: 'Estimate' })
    expect(
      within(menu)
        .getAllByRole('button')
        .map((option) => option.textContent),
    ).toEqual(['0 Points', '1 Point', '2 Points', '4 Points', '8 Points'])
    expect(within(menu).getByRole('button', { name: '1 Point' })).toHaveAttribute(
      'aria-current',
      'true',
    )
  })

  it('reports the picked estimate and closes', async () => {
    const user = userEvent.setup()
    const props = menuProps()
    const onChange = vi.fn()
    render(<EstimateField {...props} triggerId="estimate" value={null} onChange={onChange} />)

    await user.click(screen.getByRole('button', { name: '8 Points' }))

    expect(onChange).toHaveBeenCalledWith('EIGHT')
    expect(props.onClose).toHaveBeenCalledTimes(1)
  })

  it('describes the trigger by its validation message', () => {
    render(
      <>
        <EstimateField
          {...menuProps()}
          isOpen={false}
          triggerId="estimate"
          describedBy="estimate-message"
          value={null}
          onChange={vi.fn()}
        />
        <p id="estimate-message">An estimate is required.</p>
      </>,
    )

    const trigger = screen.getByRole('button', { name: 'Estimate' })
    expect(trigger).toHaveAttribute('id', 'estimate')
    expect(trigger).toHaveAccessibleDescription('An estimate is required.')
  })
})

/** The desktop calendar and the mobile dialog; jsdom renders both. */
function dueDatePickers() {
  const [desktop, mobile] = screen.getAllByRole('dialog', { name: 'Choose due date' })
  if (desktop === undefined || mobile === undefined) throw new Error('date pickers missing')
  return { desktop, mobile }
}

describe('DueDateField', () => {
  it('names a filled trigger after the field and shows the short date', () => {
    render(
      <DueDateField
        {...menuProps()}
        isOpen={false}
        triggerId="due"
        value="2026-08-10"
        onChange={vi.fn()}
      />,
    )

    const trigger = screen.getByRole('button', { name: 'Due date: Aug. 10 2026' })
    expect(trigger).toHaveTextContent('Aug. 10 2026')
    expect(trigger).toHaveAttribute('aria-haspopup', 'dialog')
  })

  it('picks a day from the desktop calendar at once', async () => {
    const user = userEvent.setup()
    const props = menuProps()
    const onChange = vi.fn()
    render(<DueDateField {...props} triggerId="due" value="2026-08-10" onChange={onChange} />)
    const { desktop } = dueDatePickers()

    await user.click(within(desktop).getByRole('button', { name: 'Wednesday, August 12, 2026' }))

    expect(onChange).toHaveBeenCalledWith('2026-08-12')
    expect(props.onClose).toHaveBeenCalledTimes(1)
  })

  it('picks a day from the mobile dialog only once it is confirmed', async () => {
    const user = userEvent.setup()
    const props = menuProps()
    const onChange = vi.fn()
    render(<DueDateField {...props} triggerId="due" value="2026-08-10" onChange={onChange} />)
    const { mobile: dialog } = dueDatePickers()

    await user.click(within(dialog).getByRole('button', { name: 'Wednesday, August 12, 2026' }))
    expect(onChange).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: 'OK' }))

    expect(onChange).toHaveBeenCalledWith('2026-08-12')
    expect(props.onClose).toHaveBeenCalledTimes(1)
  })

  it('leaves the date alone when the mobile dialog is cancelled', async () => {
    const user = userEvent.setup()
    const props = menuProps()
    const onChange = vi.fn()
    render(<DueDateField {...props} triggerId="due" value="2026-08-10" onChange={onChange} />)
    const { mobile: dialog } = dueDatePickers()

    await user.click(within(dialog).getByRole('button', { name: 'Wednesday, August 12, 2026' }))
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))

    expect(onChange).not.toHaveBeenCalled()
    expect(props.onClose).toHaveBeenCalledTimes(1)
  })
})
