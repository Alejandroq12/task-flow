import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useDiscardGuard } from '@/features/tasks/task-form-discard-guard'
import { DiscardPrompt } from '@/features/tasks/task-form-discard-prompt'

function Form({
  isDirty = true,
  isBlocked = false,
  onClose,
}: {
  isDirty?: boolean
  isBlocked?: boolean
  onClose: () => void
}) {
  const { isConfirming, dismiss, keepEditing, keepEditingRef } = useDiscardGuard({
    isDirty,
    isBlocked,
    onClose,
    fallbackId: 'title',
  })
  return (
    <>
      <input id="title" aria-label="Title" />
      <button type="button">Label</button>
      <button type="button" onClick={dismiss}>
        Close
      </button>
      {isConfirming ? (
        <DiscardPrompt
          keepEditingRef={keepEditingRef}
          onKeepEditing={keepEditing}
          onDiscard={onClose}
        />
      ) : (
        <button type="button" onClick={dismiss}>
          Cancel
        </button>
      )}
    </>
  )
}

function renderForm(props: { isDirty?: boolean; isBlocked?: boolean } = {}) {
  const onClose = vi.fn()
  render(<Form {...props} onClose={onClose} />)
  return { onClose, user: userEvent.setup() }
}

describe('useDiscardGuard', () => {
  it('closes at once when nothing changed', async () => {
    const { onClose, user } = renderForm({ isDirty: false })

    await user.click(screen.getByRole('button', { name: 'Close' }))

    expect(onClose).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('asks before closing with edits', async () => {
    const { onClose, user } = renderForm()

    await user.click(screen.getByRole('button', { name: 'Close' }))

    expect(
      screen.getByRole('alertdialog', { name: 'Discard unsaved changes?' }),
    ).toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('does nothing while closing is blocked', async () => {
    const { onClose, user } = renderForm({ isBlocked: true })

    await user.click(screen.getByRole('button', { name: 'Close' }))

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('brings focus back to the question when close is pressed again', async () => {
    const { onClose, user } = renderForm()
    const close = screen.getByRole('button', { name: 'Close' })

    await user.click(close)
    await user.click(close)

    expect(screen.getByRole('button', { name: 'Keep editing' })).toHaveFocus()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('returns to the control focused when the question was raised', async () => {
    const { user } = renderForm()
    const close = screen.getByRole('button', { name: 'Close' })

    await user.click(close)
    await user.click(screen.getByRole('button', { name: 'Keep editing' }))

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(close).toHaveFocus()
  })

  it('falls back to the given element when that control is gone', async () => {
    const { user } = renderForm()

    // The question replaces the Cancel button it was raised from.
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await user.click(screen.getByRole('button', { name: 'Keep editing' }))

    expect(screen.getByRole('textbox', { name: 'Title' })).toHaveFocus()
  })

  it('closes when the edits are discarded', async () => {
    const { onClose, user } = renderForm()

    await user.click(screen.getByRole('button', { name: 'Close' }))
    await user.click(screen.getByRole('button', { name: 'Discard' }))

    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
