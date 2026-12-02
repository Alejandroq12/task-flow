import { useCallback, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Toaster } from '@/components/ui/Toaster'
import type { AppNotification } from '@/components/ui/notifications-context'
import { useDialogFocus } from '@/components/ui/use-dialog-focus'

function toast(id: number, message: string): AppNotification {
  return { id, message, tone: 'success', read: false, createdAt: 0 }
}

/** Owns the toast list the way NotificationsProvider does. */
function Harness({ initial }: { initial: AppNotification[] }) {
  const [toasts, setToasts] = useState(initial)
  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((item) => item.id !== id))
  }, [])
  return (
    <>
      <button type="button">outside</button>
      <Toaster toasts={toasts} onDismiss={dismiss} />
      {/* After the stack, so Tab from "outside" lands on the first toast. */}
      <button
        type="button"
        onClick={() => {
          setToasts((current) => [...current, toast(100 + current.length, 'Added.')])
        }}
      >
        add
      </button>
    </>
  )
}

const closeButtons = () => screen.queryAllByRole('button', { name: 'Dismiss notification' })

function onlyCloseButton() {
  const [button, ...rest] = closeButtons()
  if (button === undefined || rest.length > 0) throw new Error('expected exactly one toast')
  return button
}

describe('Toaster close button focus', () => {
  it('moves keyboard focus to the next toast when one is closed', async () => {
    const user = userEvent.setup()
    render(<Harness initial={[toast(1, 'First.'), toast(2, 'Second.')]} />)
    await user.tab()
    await user.tab()
    expect(closeButtons()[0]).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(screen.queryByText('First.')).not.toBeInTheDocument()
    expect(closeButtons()).toHaveLength(1)
    expect(closeButtons()[0]).toHaveFocus()
  })

  it('hands keyboard focus back once the last toast is closed', async () => {
    const user = userEvent.setup()
    render(<Harness initial={[toast(1, 'Only.')]} />)
    await user.tab()
    await user.tab()
    await user.keyboard('{Enter}')
    expect(closeButtons()).toHaveLength(0)
    expect(screen.getByRole('button', { name: 'outside' })).toHaveFocus()
  })

  it('lets go of focus when where it came from has since gone', async () => {
    const user = userEvent.setup()
    const onDismiss = vi.fn()
    function Page({ opener }: { opener: boolean }) {
      return (
        <>
          {opener && <button type="button">opener</button>}
          <Toaster toasts={[toast(1, 'Only.')]} onDismiss={onDismiss} />
        </>
      )
    }
    const { rerender } = render(<Page opener />)
    screen.getByRole('button', { name: 'opener' }).focus()
    await user.keyboard('{F8}')
    const close = onlyCloseButton()
    expect(close).toHaveFocus()
    rerender(<Page opener={false} />)
    await user.keyboard('{Enter}')
    expect(onDismiss).toHaveBeenCalledWith(1)
    // Not left on the close button, which would keep the stack held.
    expect(close).not.toHaveFocus()
    expect(document.body).toHaveFocus()
  })

  it('returns focus to where it was after a pointer close', async () => {
    const user = userEvent.setup()
    render(<Harness initial={[toast(1, 'First.'), toast(2, 'Second.')]} />)
    const outside = screen.getByRole('button', { name: 'outside' })
    outside.focus()
    const [firstClose] = closeButtons()
    if (firstClose === undefined) throw new Error('no close button')
    await user.click(firstClose)
    expect(closeButtons()).toHaveLength(1)
    expect(outside).toHaveFocus()
  })
})

describe('Toaster keyboard', () => {
  it('closes the focused toast with Escape', async () => {
    const user = userEvent.setup()
    render(<Harness initial={[toast(1, 'First.'), toast(2, 'Second.')]} />)
    await user.tab()
    await user.tab()
    await user.keyboard('{Escape}')
    expect(screen.queryByText('First.')).not.toBeInTheDocument()
    expect(screen.getByText('Second.')).toBeInTheDocument()
    expect(closeButtons()[0]).toHaveFocus()
  })

  it('closes only one toast while Escape is held', async () => {
    const user = userEvent.setup()
    render(<Harness initial={[toast(1, 'First.'), toast(2, 'Second.'), toast(3, 'Third.')]} />)
    await user.tab()
    await user.tab()
    // user-event never marks a keydown as a repeat; fire them by hand.
    await user.keyboard('{Escape}')
    for (let i = 0; i < 2; i += 1) {
      fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape', repeat: true })
    }
    expect(screen.queryByText('First.')).not.toBeInTheDocument()
    expect(closeButtons()).toHaveLength(2)
    expect(closeButtons()[0]).toHaveFocus()
  })

  it('jumps to the newest toast with F8 and comes back once all are closed', async () => {
    const user = userEvent.setup()
    render(<Harness initial={[toast(1, 'First.'), toast(2, 'Second.')]} />)
    const outside = screen.getByRole('button', { name: 'outside' })
    outside.focus()
    await user.keyboard('{F8}')
    expect(closeButtons()[1]).toHaveAccessibleDescription('Second.')
    expect(closeButtons()[1]).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(onlyCloseButton()).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(closeButtons()).toHaveLength(0)
    expect(outside).toHaveFocus()
  })

  it('ignores F8 while no toast is showing', async () => {
    const user = userEvent.setup()
    render(<Harness initial={[]} />)
    const outside = screen.getByRole('button', { name: 'outside' })
    outside.focus()
    await user.keyboard('{F8}')
    expect(outside).toHaveFocus()
  })

  it('leaves F8 with a modifier, or already handled, to whoever wants it', async () => {
    const user = userEvent.setup()
    render(<Harness initial={[toast(1, 'Saved.')]} />)
    const outside = screen.getByRole('button', { name: 'outside' })
    outside.focus()
    await user.keyboard('{Shift>}{F8}{/Shift}')
    await user.keyboard('{Control>}{F8}{/Control}')
    await user.keyboard('{Alt>}{F8}{/Alt}')
    expect(outside).toHaveFocus()
    // Fired on the opener, whose handler runs before the Toaster's window one.
    const claim = (event: KeyboardEvent) => {
      event.preventDefault()
    }
    outside.addEventListener('keydown', claim)
    await user.keyboard('{F8}')
    outside.removeEventListener('keydown', claim)
    expect(outside).toHaveFocus()
  })

  it('leaves F8 alone while a dialog is open', async () => {
    const user = userEvent.setup()
    function Dialog() {
      const { containerRef, trapFocus } = useDialogFocus(() => undefined)
      return (
        <div ref={containerRef} role="dialog" aria-modal="true" onKeyDown={trapFocus}>
          <button type="button" autoFocus>
            inside
          </button>
        </div>
      )
    }
    render(
      <>
        <Harness initial={[toast(1, 'Saved.')]} />
        <Dialog />
      </>,
    )
    // Added after the Toaster's own listener, so it sees what that one did.
    const onWindowKeyDown = vi.fn((event: KeyboardEvent) => event.defaultPrevented)
    window.addEventListener('keydown', onWindowKeyDown)
    const inside = screen.getByRole('button', { name: 'inside' })
    expect(inside).toHaveFocus()
    await user.keyboard('{F8}')
    window.removeEventListener('keydown', onWindowKeyDown)
    expect(inside).toHaveFocus()
    // Not swallowed either, so the browser's own F8 still works.
    expect(onWindowKeyDown).toHaveLastReturnedWith(false)
  })

  it('keeps Escape from reaching listeners further up', async () => {
    const user = userEvent.setup()
    const onWindowKeyDown = vi.fn()
    window.addEventListener('keydown', onWindowKeyDown)
    render(<Harness initial={[toast(1, 'Only.')]} />)
    await user.tab()
    await user.tab()
    await user.keyboard('{Escape}')
    window.removeEventListener('keydown', onWindowKeyDown)
    expect(onWindowKeyDown).not.toHaveBeenCalledWith(expect.objectContaining({ key: 'Escape' }))
  })
})

describe('Toaster close button', () => {
  it('is described by the message it dismisses', () => {
    render(<Harness initial={[toast(1, 'First.'), toast(2, 'Second.')]} />)
    const [first, second] = closeButtons()
    expect(first).toHaveAccessibleDescription('First.')
    expect(second).toHaveAccessibleDescription('Second.')
  })
})

describe('Toaster timing', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  const advance = (ms: number) => {
    act(() => {
      vi.advanceTimersByTime(ms)
    })
  }

  it('dismisses a toast after four seconds', () => {
    render(<Harness initial={[toast(1, 'Saved.')]} />)
    advance(3999)
    expect(screen.getByText('Saved.')).toBeInTheDocument()
    advance(1)
    expect(screen.queryByText('Saved.')).not.toBeInTheDocument()
  })

  it('gives a long message more time to be read, up to ten seconds', () => {
    // 100 characters at 60 ms each.
    const long = 'x'.repeat(100)
    const huge = 'y'.repeat(1000)
    render(<Harness initial={[toast(1, long), toast(2, huge)]} />)
    advance(5999)
    expect(screen.getByText(long)).toBeInTheDocument()
    advance(1)
    expect(screen.queryByText(long)).not.toBeInTheDocument()
    advance(3999)
    expect(screen.getByText(huge)).toBeInTheDocument()
    advance(1)
    expect(screen.queryByText(huge)).not.toBeInTheDocument()
  })

  it('holds toasts while focus is inside the stack', () => {
    render(<Harness initial={[toast(1, 'Saved.')]} />)
    const close = onlyCloseButton()
    act(() => {
      close.focus()
    })
    advance(10_000)
    expect(screen.getByText('Saved.')).toBeInTheDocument()
    act(() => {
      screen.getByRole('button', { name: 'outside' }).focus()
    })
    advance(4000)
    expect(screen.queryByText('Saved.')).not.toBeInTheDocument()
  })

  it('holds toasts while the page is hidden', () => {
    const visibility = vi
      .spyOn(Document.prototype, 'visibilityState', 'get')
      .mockReturnValue('hidden')
    render(<Harness initial={[toast(1, 'Saved.')]} />)
    advance(10_000)
    expect(screen.getByText('Saved.')).toBeInTheDocument()
    visibility.mockReturnValue('visible')
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    advance(4000)
    expect(screen.queryByText('Saved.')).not.toBeInTheDocument()
  })

  it('resumes the rest of the stack after a pointer close', () => {
    render(<Harness initial={[toast(1, 'First.'), toast(2, 'Second.')]} />)
    fireEvent.pointerEnter(screen.getByText('First.'))
    const [firstClose] = closeButtons()
    if (firstClose === undefined) throw new Error('no close button')
    // detail 1: a real pointer click. The toast leaves from under the pointer,
    // so no pointerleave follows.
    fireEvent.click(firstClose, { detail: 1 })
    expect(screen.getByText('Second.')).toBeInTheDocument()
    advance(4000)
    expect(screen.queryByText('Second.')).not.toBeInTheDocument()
  })

  it('resumes once a touch lifts, despite the mouse events a tap leaves behind', () => {
    render(<Harness initial={[toast(1, 'Saved.')]} />)
    const message = screen.getByText('Saved.')
    fireEvent.pointerEnter(message, { pointerType: 'touch' })
    fireEvent.pointerLeave(message, { pointerType: 'touch' })
    // A tap's compatibility mouseover, with no mouseout until the next tap.
    fireEvent.mouseEnter(message)
    advance(4000)
    expect(screen.queryByText('Saved.')).not.toBeInTheDocument()
  })

  it('does not hold the next toast after the hovered stack empties', () => {
    render(<Harness initial={[toast(1, 'Saved.')]} />)
    fireEvent.pointerEnter(screen.getByText('Saved.'))
    // The close button unmounts under the pointer, so no pointerleave follows.
    fireEvent.click(onlyCloseButton())
    fireEvent.click(screen.getByRole('button', { name: 'add' }))
    expect(screen.getByText('Added.')).toBeInTheDocument()
    advance(4000)
    expect(screen.queryByText('Added.')).not.toBeInTheDocument()
  })
})
