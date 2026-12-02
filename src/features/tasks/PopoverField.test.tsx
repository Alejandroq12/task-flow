import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PopoverField } from '@/features/tasks/PopoverField'

function Field({ haspopup }: { haspopup?: 'dialog' }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <PopoverField
        className=""
        triggerClassName=""
        haspopup={haspopup}
        isOpen={open}
        onToggle={() => {
          setOpen((current) => !current)
        }}
        onFocusLeave={() => {
          setOpen(false)
        }}
        trigger="Estimate"
        triggerLabel="Estimate: 2 Points"
      >
        <button
          type="button"
          onClick={() => {
            setOpen(false)
          }}
        >
          Pick
        </button>
      </PopoverField>
      <button type="button">Next field</button>
    </>
  )
}

describe('PopoverField', () => {
  it('links the trigger to the popover only while it is open', async () => {
    const user = userEvent.setup()
    render(<Field />)
    const trigger = screen.getByRole('button', { name: 'Estimate: 2 Points' })
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(trigger).not.toHaveAttribute('aria-controls')
    expect(trigger).not.toHaveAttribute('aria-haspopup')

    await user.click(trigger)

    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    const panelId = trigger.getAttribute('aria-controls')
    expect(panelId).not.toBeNull()
    expect(document.getElementById(panelId ?? '')).toContainElement(
      screen.getByRole('button', { name: 'Pick' }),
    )
  })

  it('announces dialog popovers', () => {
    render(<Field haspopup="dialog" />)
    expect(screen.getByRole('button', { name: 'Estimate: 2 Points' })).toHaveAttribute(
      'aria-haspopup',
      'dialog',
    )
  })

  it('closes when focus moves to a control outside the field', async () => {
    const user = userEvent.setup()
    render(<Field />)

    await user.click(screen.getByRole('button', { name: 'Estimate: 2 Points' }))
    screen.getByRole('button', { name: 'Pick' }).focus()
    await user.tab()

    expect(screen.getByRole('button', { name: 'Next field' })).toHaveFocus()
    expect(screen.queryByRole('button', { name: 'Pick' })).not.toBeInTheDocument()
  })

  it('returns focus to the trigger after an option closes the popover', async () => {
    const user = userEvent.setup()
    render(<Field />)
    const trigger = screen.getByRole('button', { name: 'Estimate: 2 Points' })

    await user.click(trigger)
    await user.click(screen.getByRole('button', { name: 'Pick' }))

    expect(screen.queryByRole('button', { name: 'Pick' })).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
  })
})
