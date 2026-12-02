import { useCallback, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Toaster } from '@/components/ui/Toaster'
import type { AppNotification } from '@/components/ui/notifications-context'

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
    </>
  )
}

const closeButtons = () => screen.queryAllByRole('button', { name: 'Dismiss notification' })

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
