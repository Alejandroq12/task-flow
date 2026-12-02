import { StrictMode, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { isDialogOpen, useDialogFocus } from '@/components/ui/use-dialog-focus'

function Dialog({ onEscape }: { onEscape: () => void }) {
  const { containerRef, trapFocus } = useDialogFocus(onEscape)
  return (
    <div ref={containerRef} onKeyDown={trapFocus}>
      <button type="button" autoFocus>
        inside
      </button>
    </div>
  )
}

function Harness({ open, onEscape }: { open: boolean; onEscape: () => void }) {
  return (
    <>
      <button type="button">opener</button>
      {open && <Dialog onEscape={onEscape} />}
    </>
  )
}

describe('useDialogFocus', () => {
  it('calls onEscape when Escape is pressed', () => {
    const onEscape = vi.fn()
    render(<Dialog onEscape={onEscape} />)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onEscape).toHaveBeenCalledTimes(1)
  })

  it('ignores other keys', () => {
    const onEscape = vi.fn()
    render(<Dialog onEscape={onEscape} />)
    fireEvent.keyDown(window, { key: 'Enter' })
    expect(onEscape).not.toHaveBeenCalled()
  })

  it('ignores Escape while an IME composition is in progress', () => {
    const onEscape = vi.fn()
    render(<Dialog onEscape={onEscape} />)
    fireEvent.keyDown(window, { key: 'Escape', isComposing: true })
    expect(onEscape).not.toHaveBeenCalled()
  })

  it('ignores the repeats of a held Escape', () => {
    const onEscape = vi.fn()
    render(<Dialog onEscape={onEscape} />)
    fireEvent.keyDown(window, { key: 'Escape', repeat: true })
    expect(onEscape).not.toHaveBeenCalled()
  })

  it('leaves Escape to a control inside that already handled it', () => {
    const onEscape = vi.fn()
    function DialogWithPopup() {
      const { containerRef, trapFocus } = useDialogFocus(onEscape)
      return (
        <div ref={containerRef} onKeyDown={trapFocus}>
          <input
            aria-label="search"
            autoFocus
            onKeyDown={(event) => {
              if (event.key === 'Escape') event.preventDefault()
            }}
          />
        </div>
      )
    }
    render(<DialogWithPopup />)
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'search' }), { key: 'Escape' })
    expect(onEscape).not.toHaveBeenCalled()
  })

  it('uses the latest onEscape after a re-render', () => {
    const first = vi.fn()
    const second = vi.fn()
    const { rerender } = render(<Dialog onEscape={first} />)
    rerender(<Dialog onEscape={second} />)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledTimes(1)
  })

  it('returns focus to the opener when the dialog closes', () => {
    const { rerender } = render(<Harness open={false} onEscape={vi.fn()} />)
    const opener = screen.getByRole('button', { name: 'opener' })
    opener.focus()
    rerender(<Harness open onEscape={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'inside' })).toHaveFocus()
    rerender(<Harness open={false} onEscape={vi.fn()} />)
    expect(opener).toHaveFocus()
  })

  it('keeps initial focus inside the dialog under StrictMode', () => {
    const { rerender } = render(
      <StrictMode>
        <Harness open={false} onEscape={vi.fn()} />
      </StrictMode>,
    )
    const opener = screen.getByRole('button', { name: 'opener' })
    opener.focus()
    rerender(
      <StrictMode>
        <Harness open onEscape={vi.fn()} />
      </StrictMode>,
    )
    expect(screen.getByRole('button', { name: 'inside' })).toHaveFocus()
    rerender(
      <StrictMode>
        <Harness open={false} onEscape={vi.fn()} />
      </StrictMode>,
    )
    expect(opener).toHaveFocus()
  })

  it('sends focus that leaves the dialog back to where it was', () => {
    render(<Harness open onEscape={vi.fn()} />)
    const inside = screen.getByRole('button', { name: 'inside' })
    expect(inside).toHaveFocus()
    screen.getByRole('button', { name: 'opener' }).focus()
    expect(inside).toHaveFocus()
  })

  it('lets only the newest of two open dialogs hold focus', () => {
    render(
      <>
        <div data-testid="older">
          <Dialog onEscape={vi.fn()} />
        </div>
        <div data-testid="newer">
          <Dialog onEscape={vi.fn()} />
        </div>
      </>,
    )
    const [older, newer] = screen.getAllByRole('button', { name: 'inside' })
    newer?.focus()
    older?.focus()
    expect(newer).toHaveFocus()
  })

  it('lets Escape close only the newest of two open dialogs', () => {
    const older = vi.fn()
    const newer = vi.fn()
    render(
      <>
        <Dialog onEscape={older} />
        <Dialog onEscape={newer} />
      </>,
    )
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(newer).toHaveBeenCalledTimes(1)
    expect(older).not.toHaveBeenCalled()
  })

  it('reports whether any dialog is open', () => {
    expect(isDialogOpen()).toBe(false)
    const { rerender, unmount } = render(
      <>
        <Dialog onEscape={vi.fn()} />
        <Dialog onEscape={vi.fn()} />
      </>,
    )
    expect(isDialogOpen()).toBe(true)
    rerender(<Dialog onEscape={vi.fn()} />)
    expect(isDialogOpen()).toBe(true)
    unmount()
    expect(isDialogOpen()).toBe(false)
  })

  it('stops listening for Escape after unmount', () => {
    const onEscape = vi.fn()
    const { unmount } = render(<Dialog onEscape={onEscape} />)
    unmount()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onEscape).not.toHaveBeenCalled()
  })
})

function TrapDialog({ children }: { children: ReactNode }) {
  const { containerRef, trapFocus } = useDialogFocus(vi.fn())
  return (
    <div ref={containerRef} onKeyDown={trapFocus}>
      {children}
    </div>
  )
}

describe('useDialogFocus Tab cycle', () => {
  beforeEach(() => {
    // jsdom does no layout, so every element reports no boxes; give them one
    // so the trap treats them as visible.
    vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([
      new DOMRect(0, 0, 10, 10),
    ] as unknown as DOMRectList)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('wraps Tab from the last control to the first', async () => {
    const user = userEvent.setup()
    render(
      <TrapDialog>
        <button type="button">first</button>
        <button type="button">last</button>
      </TrapDialog>,
    )
    screen.getByRole('button', { name: 'last' }).focus()
    await user.tab()
    expect(screen.getByRole('button', { name: 'first' })).toHaveFocus()
  })

  it('wraps Shift+Tab from the first control to the last', async () => {
    const user = userEvent.setup()
    render(
      <TrapDialog>
        <button type="button">first</button>
        <button type="button">last</button>
      </TrapDialog>,
    )
    screen.getByRole('button', { name: 'first' }).focus()
    await user.tab({ shift: true })
    expect(screen.getByRole('button', { name: 'last' })).toHaveFocus()
  })

  it('leaves controls with a negative tabindex out of the cycle', async () => {
    const user = userEvent.setup()
    render(
      <TrapDialog>
        <button type="button">first</button>
        <button type="button">last</button>
        {/* Like the click-to-close backdrop: clickable, never a Tab stop. */}
        <button type="button" tabIndex={-1}>
          backdrop
        </button>
      </TrapDialog>,
    )
    screen.getByRole('button', { name: 'first' }).focus()
    await user.tab({ shift: true })
    expect(screen.getByRole('button', { name: 'last' })).toHaveFocus()
  })

  it('leaves Tab to a control inside that already handled it', async () => {
    const user = userEvent.setup()
    render(
      <TrapDialog>
        <button type="button">first</button>
        <input
          aria-label="tag"
          onKeyDown={(event) => {
            // Tab accepts the suggestion and stays put, as a combobox may.
            if (event.key === 'Tab') event.preventDefault()
          }}
        />
      </TrapDialog>,
    )
    const input = screen.getByRole('textbox', { name: 'tag' })
    input.focus()
    await user.tab()
    expect(input).toHaveFocus()
  })

  it('treats controls in a disabled fieldset as outside the cycle', async () => {
    const user = userEvent.setup()
    render(
      <TrapDialog>
        <button type="button">first</button>
        <button type="button">middle</button>
        <fieldset disabled>
          <button type="button">locked</button>
        </fieldset>
      </TrapDialog>,
    )
    screen.getByRole('button', { name: 'middle' }).focus()
    await user.tab()
    expect(screen.getByRole('button', { name: 'first' })).toHaveFocus()
  })

  it('treats a radio group as a single stop', async () => {
    const user = userEvent.setup()
    render(
      <TrapDialog>
        <button type="button">first</button>
        <fieldset>
          <legend>Size</legend>
          <input type="radio" name="size" aria-label="Small" defaultChecked />
          <input type="radio" name="size" aria-label="Large" />
        </fieldset>
      </TrapDialog>,
    )
    // Tab leaves the checked radio for the next stop, which is back at the top.
    screen.getByRole('radio', { name: 'Small' }).focus()
    await user.tab()
    expect(screen.getByRole('button', { name: 'first' })).toHaveFocus()
    await user.tab({ shift: true })
    expect(screen.getByRole('radio', { name: 'Small' })).toHaveFocus()
  })

  it('keeps same-named radios in different forms as separate stops', async () => {
    const user = userEvent.setup()
    render(
      <TrapDialog>
        <button type="button">first</button>
        <form aria-label="Filters">
          <input type="radio" name="size" aria-label="Filter size" />
        </form>
        <form aria-label="Edit">
          <input type="radio" name="size" aria-label="Edit size" />
        </form>
      </TrapDialog>,
    )
    // Each form's radio is its own group, so the last stop is the second one.
    screen.getByRole('button', { name: 'first' }).focus()
    await user.tab({ shift: true })
    expect(screen.getByRole('radio', { name: 'Edit size' })).toHaveFocus()
  })

  it('moves on from any radio of a group with nothing checked', async () => {
    const user = userEvent.setup()
    render(
      <TrapDialog>
        <button type="button">first</button>
        <fieldset>
          <legend>Size</legend>
          <input type="radio" name="size" aria-label="Small" />
          <input type="radio" name="size" aria-label="Large" />
        </fieldset>
        <button type="button">last</button>
      </TrapDialog>,
    )
    // Where Shift+Tab into the group lands: its last radio, not its stop.
    screen.getByRole('radio', { name: 'Large' }).focus()
    await user.tab()
    expect(screen.getByRole('button', { name: 'last' })).toHaveFocus()
  })

  it('counts a disclosure summary as a stop', async () => {
    const user = userEvent.setup()
    render(
      <TrapDialog>
        <details>
          <summary>More options</summary>
          <p>Hidden detail</p>
        </details>
        <button type="button">last</button>
      </TrapDialog>,
    )
    screen.getByRole('button', { name: 'last' }).focus()
    await user.tab()
    expect(screen.getByText('More options')).toHaveFocus()
  })

  it('keeps Tab inside when no control can take focus', () => {
    render(
      <TrapDialog>
        <h2 tabIndex={-1}>heading</h2>
        <button type="button" disabled>
          saving
        </button>
      </TrapDialog>,
    )
    const heading = screen.getByRole('heading', { name: 'heading' })
    heading.focus()
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
    heading.dispatchEvent(tab)
    expect(tab.defaultPrevented).toBe(true)
    expect(heading).toHaveFocus()
  })

  it('focuses the first control when the dialog sets no initial focus', () => {
    render(
      <TrapDialog>
        <p>Text first</p>
        <button type="button">first</button>
        <button type="button">last</button>
      </TrapDialog>,
    )
    expect(screen.getByRole('button', { name: 'first' })).toHaveFocus()
  })

  it('skips controls that are not rendered', async () => {
    const user = userEvent.setup()
    vi.spyOn(HTMLElement.prototype, 'getClientRects').mockImplementation(function (
      this: HTMLElement,
    ) {
      return (this.closest('[hidden]') === null
        ? [new DOMRect(0, 0, 10, 10)]
        : []) as unknown as DOMRectList
    })
    render(
      <TrapDialog>
        <button type="button">first</button>
        <button type="button">last</button>
        <div hidden>
          <button type="button">collapsed</button>
        </div>
      </TrapDialog>,
    )
    screen.getByRole('button', { name: 'last' }).focus()
    await user.tab()
    expect(screen.getByRole('button', { name: 'first' })).toHaveFocus()
  })

  it('skips controls made invisible with visibility: hidden', async () => {
    const user = userEvent.setup()
    render(
      <TrapDialog>
        <button type="button">first</button>
        <button type="button">last</button>
        <button type="button" style={{ visibility: 'hidden' }}>
          ghost
        </button>
      </TrapDialog>,
    )
    screen.getByRole('button', { name: 'last' }).focus()
    await user.tab()
    expect(screen.getByRole('button', { name: 'first' })).toHaveFocus()
  })

  it('skips controls inside an inert subtree', async () => {
    const user = userEvent.setup()
    render(
      <TrapDialog>
        <button type="button">first</button>
        <button type="button">last</button>
        <div inert>
          <button type="button">frozen</button>
        </div>
      </TrapDialog>,
    )
    screen.getByRole('button', { name: 'last' }).focus()
    await user.tab()
    expect(screen.getByRole('button', { name: 'first' })).toHaveFocus()
  })

  it('sends focus that escapes to the first control once the last one is gone', async () => {
    const user = userEvent.setup()
    function Shrinking() {
      const [extra, setExtra] = useState(true)
      return (
        <>
          <button type="button">behind</button>
          <TrapDialog>
            <button type="button">first</button>
            {extra && (
              <button
                type="button"
                onClick={() => {
                  setExtra(false)
                }}
              >
                remove me
              </button>
            )}
          </TrapDialog>
        </>
      )
    }
    render(<Shrinking />)
    await user.click(screen.getByRole('button', { name: 'remove me' }))
    screen.getByRole('button', { name: 'behind' }).focus()
    expect(screen.getByRole('button', { name: 'first' })).toHaveFocus()
  })

  it('sends focus that escapes to the first control once the last one is disabled', async () => {
    const user = userEvent.setup()
    function Saving() {
      const [saving, setSaving] = useState(false)
      return (
        <>
          <button type="button">behind</button>
          <TrapDialog>
            <button type="button">first</button>
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                setSaving(true)
              }}
            >
              save
            </button>
          </TrapDialog>
        </>
      )
    }
    render(<Saving />)
    await user.click(screen.getByRole('button', { name: 'save' }))
    expect(screen.getByRole('button', { name: 'save' })).toBeDisabled()
    screen.getByRole('button', { name: 'behind' }).focus()
    expect(screen.getByRole('button', { name: 'first' })).toHaveFocus()
  })

  it('re-enters the cycle from an element focused outside it', async () => {
    const user = userEvent.setup()
    render(
      <TrapDialog>
        <h2 tabIndex={-1}>heading</h2>
        <button type="button">first</button>
        <button type="button">last</button>
      </TrapDialog>,
    )
    screen.getByRole('heading', { name: 'heading' }).focus()
    await user.tab({ shift: true })
    expect(screen.getByRole('button', { name: 'last' })).toHaveFocus()
  })
})
