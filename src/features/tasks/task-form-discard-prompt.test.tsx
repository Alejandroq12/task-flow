import { createRef } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DiscardPrompt } from '@/features/tasks/task-form-discard-prompt'

function renderPrompt() {
  const onKeepEditing = vi.fn()
  const onDiscard = vi.fn()
  render(<DiscardPrompt onKeepEditing={onKeepEditing} onDiscard={onDiscard} />)
  return { onKeepEditing, onDiscard, user: userEvent.setup() }
}

describe('DiscardPrompt', () => {
  it('is an alertdialog named by its question', () => {
    renderPrompt()
    expect(
      screen.getByRole('alertdialog', { name: 'Discard unsaved changes?' }),
    ).toBeInTheDocument()
  })

  it('focuses the safe choice when it appears', () => {
    renderPrompt()
    expect(screen.getByRole('button', { name: 'Keep editing' })).toHaveFocus()
  })

  it('keeps editing on Enter, since that choice has focus', async () => {
    const { onKeepEditing, onDiscard, user } = renderPrompt()

    await user.keyboard('{Enter}')

    expect(onKeepEditing).toHaveBeenCalledTimes(1)
    expect(onDiscard).not.toHaveBeenCalled()
  })

  it('discards only when Discard is chosen', async () => {
    const { onKeepEditing, onDiscard, user } = renderPrompt()

    await user.click(screen.getByRole('button', { name: 'Discard' }))

    expect(onDiscard).toHaveBeenCalledTimes(1)
    expect(onKeepEditing).not.toHaveBeenCalled()
  })

  it('hands the form its Keep editing button, to bring focus back to it', () => {
    const keepEditingRef = createRef<HTMLButtonElement>()
    render(
      <DiscardPrompt keepEditingRef={keepEditingRef} onKeepEditing={vi.fn()} onDiscard={vi.fn()} />,
    )

    expect(keepEditingRef.current).toBe(screen.getByRole('button', { name: 'Keep editing' }))
  })
})
