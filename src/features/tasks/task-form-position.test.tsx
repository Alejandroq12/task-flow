import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PositionField } from '@/features/tasks/task-form-position'

function renderField(props: Partial<Parameters<typeof PositionField>[0]> = {}) {
  const onChange = vi.fn()
  render(<PositionField id="position" className="" value="3" onChange={onChange} {...props} />)
  return { onChange, input: screen.getByRole('spinbutton', { name: 'Position' }) }
}

describe('PositionField', () => {
  it('is a required whole-number input named by its label', () => {
    const { input } = renderField()

    expect(input).toHaveAttribute('id', 'position')
    expect(input).toHaveAttribute('aria-required', 'true')
    expect(input).toHaveAttribute('inputmode', 'numeric')
    expect(input).toHaveAttribute('step', '1')
    expect(input).toHaveValue(3)
    expect(input).not.toHaveAttribute('aria-invalid')
  })

  it('reports the raw text typed', async () => {
    const user = userEvent.setup()
    const { input, onChange } = renderField({ value: '' })

    await user.type(input, '7')

    expect(onChange).toHaveBeenLastCalledWith('7')
  })

  it('is marked invalid and described by its message while one is shown', () => {
    render(
      <>
        <PositionField
          id="position"
          className=""
          value="-1"
          onChange={vi.fn()}
          describedBy="position-message"
        />
        <p id="position-message">Position must be a whole number.</p>
      </>,
    )

    const input = screen.getByRole('spinbutton', { name: 'Position' })
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription('Position must be a whole number.')
  })

  it('can be made read-only', async () => {
    const user = userEvent.setup()
    const { input, onChange } = renderField({ readOnly: true })

    await user.type(input, '7')

    expect(input).toHaveAttribute('readonly')
    expect(onChange).not.toHaveBeenCalled()
  })

  it('keeps its value when the mouse wheel turns over it while focused', () => {
    const { input } = renderField()
    input.focus()

    const notCancelled = fireEvent.wheel(input, { deltaY: 100 })

    expect(notCancelled).toBe(false)
  })

  it('lets the wheel scroll the page while it is not focused', () => {
    const { input } = renderField()

    const notCancelled = fireEvent.wheel(input, { deltaY: 100 })

    expect(notCancelled).toBe(true)
  })
})
