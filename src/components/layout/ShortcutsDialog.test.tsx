import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ShortcutsDialog } from '@/components/layout/ShortcutsDialog'

function renderDialog(onClose = vi.fn()) {
  render(
    <>
      <button type="button">Opener</button>
      <ShortcutsDialog onClose={onClose} />
    </>,
  )
  return { onClose, dialog: screen.getByRole('dialog', { name: 'Keyboard shortcuts' }) }
}

describe('ShortcutsDialog', () => {
  it('lists every shortcut as a key paired with what it does', () => {
    const { dialog } = renderDialog()
    // A description list, so each key is read out with its description.
    const terms = within(dialog).getAllByRole('term')
    const definitions = within(dialog).getAllByRole('definition')
    expect(terms.map((term) => term.textContent)).toEqual([
      '/',
      'N',
      'G then D',
      'G then M',
      'G then S',
      '?',
      'F8',
      'Esc',
    ])
    expect(definitions.map((definition) => definition.textContent)).toEqual([
      'Focus search',
      'Add a task (Dashboard and My Task)',
      'Go to Dashboard',
      'Go to My Task',
      'Go to Settings',
      'Show or hide keyboard shortcuts',
      'Focus the newest toast',
      'Close a dialog, menu or panel',
    ])
  })

  it('gives each key of a sequence its own keycap', () => {
    const { dialog } = renderDialog()
    const term = within(dialog).getByText('Go to Dashboard').previousElementSibling
    expect(term).not.toBeNull()
    const keys = [...(term?.querySelectorAll('kbd') ?? [])].map((key) => key.textContent)
    expect(keys).toEqual(['G', 'D'])
  })

  it('is modal and starts on the Close button', () => {
    const { dialog } = renderDialog()
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(within(dialog).getByRole('button', { name: 'Close' })).toHaveFocus()
  })

  it('closes from the Close button, the backdrop and Escape', async () => {
    const user = userEvent.setup()
    const { onClose } = renderDialog()

    await user.click(screen.getByRole('button', { name: 'Close' }))
    await user.click(screen.getByRole('button', { name: 'Close dialog' }))
    await user.keyboard('{Escape}')

    expect(onClose).toHaveBeenCalledTimes(3)
  })

  it('closes on ? as well, the key that opened it', async () => {
    const user = userEvent.setup()
    const { onClose } = renderDialog()
    await user.keyboard('?')
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('stays open on ? held down or pressed with a modifier', async () => {
    const user = userEvent.setup()
    const { onClose } = renderDialog()
    // The repeats of the very key press that opened the dialog.
    fireEvent.keyDown(screen.getByRole('button', { name: 'Close' }), { key: '?', repeat: true })
    await user.keyboard('{Control>}?{/Control}')
    expect(onClose).not.toHaveBeenCalled()
  })
})
