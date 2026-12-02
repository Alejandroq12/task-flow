import { useState, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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
  })
})
