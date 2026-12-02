import { StrictMode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { useDialogFocus } from '@/components/ui/use-dialog-focus'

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

  it('stops listening for Escape after unmount', () => {
    const onEscape = vi.fn()
    const { unmount } = render(<Dialog onEscape={onEscape} />)
    unmount()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onEscape).not.toHaveBeenCalled()
  })
})
