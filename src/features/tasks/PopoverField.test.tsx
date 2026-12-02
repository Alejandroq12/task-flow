import { useState, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PopoverField } from '@/features/tasks/PopoverField'

function Field({ haspopup, disabled }: { haspopup?: 'dialog'; disabled?: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <PopoverField
        className=""
        triggerClassName=""
        haspopup={haspopup}
        disabled={disabled}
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

/** A field whose trigger toggles a popover holding `children`. */
function ContentField({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <PopoverField
      className=""
      triggerClassName=""
      isOpen={open}
      onToggle={() => {
        setOpen((current) => !current)
      }}
      onFocusLeave={() => {
        setOpen(false)
      }}
      trigger="Field"
    >
      {children}
    </PopoverField>
  )
}

/** A field whose options can change while it is open, as when they load. */
function OptionsField({ options, current }: { options: string[]; current: string }) {
  const [open, setOpen] = useState(false)
  return (
    <PopoverField
      className=""
      triggerClassName=""
      isOpen={open}
      onToggle={() => {
        setOpen((value) => !value)
      }}
      contentKey={options.join()}
      trigger="Field"
    >
      <button type="button">None</button>
      {options.map((option) => (
        <button key={option} type="button" aria-current={option === current}>
          {option}
        </button>
      ))}
    </PopoverField>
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

  it('opens an option panel with the arrow keys', async () => {
    const user = userEvent.setup()
    render(<Field />)
    const trigger = screen.getByRole('button', { name: 'Estimate: 2 Points' })
    trigger.focus()

    await user.keyboard('{ArrowDown}')

    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('button', { name: 'Pick' })).toBeInTheDocument()
  })

  it('stays shut but focusable while disabled', async () => {
    const user = userEvent.setup()
    render(<Field disabled />)
    const trigger = screen.getByRole('button', { name: 'Estimate: 2 Points' })
    expect(trigger).toHaveAttribute('aria-disabled', 'true')
    expect(trigger).toBeEnabled()

    await user.click(trigger)
    await user.keyboard('{ArrowDown}')

    expect(trigger).toHaveFocus()
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('button', { name: 'Pick' })).not.toBeInTheDocument()
  })

  it('is not marked disabled by default', () => {
    render(<Field />)
    expect(screen.getByRole('button', { name: 'Estimate: 2 Points' })).not.toHaveAttribute(
      'aria-disabled',
    )
  })

  it('leaves the arrow keys alone on a dialog trigger', async () => {
    const user = userEvent.setup()
    render(<Field haspopup="dialog" />)
    const trigger = screen.getByRole('button', { name: 'Estimate: 2 Points' })
    trigger.focus()

    await user.keyboard('{ArrowDown}')

    expect(trigger).toHaveAttribute('aria-expanded', 'false')
  })

  it('leaves arrow chords with a modifier key alone', async () => {
    const user = userEvent.setup()
    render(<Field />)
    const trigger = screen.getByRole('button', { name: 'Estimate: 2 Points' })
    trigger.focus()

    await user.keyboard('{Alt>}{ArrowDown}{/Alt}')
    await user.keyboard('{Shift>}{ArrowUp}{/Shift}')
    await user.keyboard('{Control>}{ArrowDown}{/Control}')

    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(trigger).toHaveFocus()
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

  it('stays open when a non-focusable part of the popover is clicked', async () => {
    const user = userEvent.setup()
    render(
      <ContentField>
        <span>Estimate</span>
        <button type="button">One</button>
      </ContentField>,
    )

    await user.click(screen.getByRole('button', { name: 'Field' }))
    await user.click(screen.getByRole('button', { name: 'One' }))
    await user.click(screen.getByText('Estimate', { selector: 'span' }))

    expect(screen.getByRole('button', { name: 'One' })).toBeInTheDocument()
  })

  describe('initial focus', () => {
    // jsdom has no layout; treat elements marked data-hidden as not rendered.
    beforeEach(() => {
      vi.spyOn(Element.prototype, 'getClientRects').mockImplementation(function (this: Element) {
        return { length: this.closest('[data-hidden]') === null ? 1 : 0 } as unknown as DOMRectList
      })
    })

    afterEach(() => {
      vi.restoreAllMocks()
    })

    it('focuses the current choice', async () => {
      const user = userEvent.setup()
      render(
        <ContentField>
          <button type="button">One</button>
          <button type="button" aria-current="true">
            Two
          </button>
        </ContentField>,
      )

      await user.click(screen.getByRole('button', { name: 'Field' }))

      expect(screen.getByRole('button', { name: 'Two' })).toHaveFocus()
    })

    it("focuses today's date when nothing is chosen", async () => {
      const user = userEvent.setup()
      render(
        <ContentField>
          <button type="button">Previous month</button>
          <button type="button" aria-current="date">
            6
          </button>
        </ContentField>,
      )

      await user.click(screen.getByRole('button', { name: 'Field' }))

      expect(screen.getByRole('button', { name: '6' })).toHaveFocus()
    })

    it('otherwise focuses the first enabled option that is rendered', async () => {
      const user = userEvent.setup()
      render(
        <ContentField>
          <button type="button" disabled>
            Disabled
          </button>
          <div data-hidden>
            <button type="button">Hidden</button>
          </div>
          <button type="button">Visible</button>
        </ContentField>,
      )

      await user.click(screen.getByRole('button', { name: 'Field' }))

      expect(screen.getByRole('button', { name: 'Visible' })).toHaveFocus()
    })

    it('goes back into an open panel with the arrow keys from its trigger', async () => {
      const user = userEvent.setup()
      render(
        <ContentField>
          <button type="button">One</button>
          <button type="button" aria-current="true">
            Two
          </button>
        </ContentField>,
      )
      const trigger = screen.getByRole('button', { name: 'Field' })

      await user.click(trigger)
      await user.tab({ shift: true })
      await user.tab({ shift: true })
      expect(trigger).toHaveFocus()
      await user.keyboard('{ArrowDown}')

      expect(trigger).toHaveAttribute('aria-expanded', 'true')
      expect(screen.getByRole('button', { name: 'Two' })).toHaveFocus()
    })

    describe('when the options change while open', () => {
      it('moves on to the current choice once it appears', async () => {
        const user = userEvent.setup()
        const { rerender } = render(<OptionsField options={[]} current="Two" />)

        await user.click(screen.getByRole('button', { name: 'Field' }))
        expect(screen.getByRole('button', { name: 'None' })).toHaveFocus()
        rerender(<OptionsField options={['One', 'Two']} current="Two" />)

        expect(screen.getByRole('button', { name: 'Two' })).toHaveFocus()
      })

      it('leaves focus alone once the user has moved it', async () => {
        const user = userEvent.setup()
        const { rerender } = render(<OptionsField options={['One']} current="Two" />)

        await user.click(screen.getByRole('button', { name: 'Field' }))
        screen.getByRole('button', { name: 'One' }).focus()
        rerender(<OptionsField options={['One', 'Two']} current="Two" />)

        expect(screen.getByRole('button', { name: 'One' })).toHaveFocus()
      })

      it('recovers focus from an option that went away', async () => {
        const user = userEvent.setup()
        const { rerender } = render(<OptionsField options={['Retry']} current="Two" />)

        await user.click(screen.getByRole('button', { name: 'Field' }))
        screen.getByRole('button', { name: 'Retry' }).focus()
        rerender(<OptionsField options={['One', 'Two']} current="Two" />)

        expect(screen.getByRole('button', { name: 'Two' })).toHaveFocus()
      })
    })
  })
})
