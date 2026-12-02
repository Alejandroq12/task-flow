import { useRef } from 'react'
import { describe, expect, it } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useSaveFocusReturn } from '@/features/tasks/task-form-save-focus'

function Form({ isPending, showSave = true }: { isPending: boolean; showSave?: boolean }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const rememberSaveOrigin = useSaveFocusReturn(isPending, containerRef, 'title')
  return (
    <div ref={containerRef}>
      <input id="title" aria-label="Title" />
      {showSave && (
        <button type="button" onClick={rememberSaveOrigin}>
          Save
        </button>
      )}
      <button type="button">Other</button>
    </div>
  )
}

/** Renders the form, starts a save from its Save button and marks it pending. */
async function startSave() {
  const user = userEvent.setup()
  const { rerender } = render(<Form isPending={false} />)
  const save = screen.getByRole('button', { name: 'Save' })
  await user.click(save)
  rerender(<Form isPending />)
  return { rerender, save }
}

describe('useSaveFocusReturn', () => {
  it('returns lost focus to where the save started once it settles', async () => {
    const { rerender, save } = await startSave()
    // Browsers blur a focused control once it is disabled; jsdom does not.
    act(() => {
      save.blur()
    })

    rerender(<Form isPending={false} />)

    expect(save).toHaveFocus()
  })

  it('falls back to the given element when that control is gone', async () => {
    const { rerender } = await startSave()
    rerender(<Form isPending showSave={false} />)
    expect(document.body).toHaveFocus()

    rerender(<Form isPending={false} showSave={false} />)

    expect(screen.getByRole('textbox', { name: 'Title' })).toHaveFocus()
  })

  it('leaves focus alone when the user moved it during the save', async () => {
    const { rerender } = await startSave()
    const other = screen.getByRole('button', { name: 'Other' })
    act(() => {
      other.focus()
    })

    rerender(<Form isPending={false} />)

    expect(other).toHaveFocus()
  })

  it('does nothing for a save it was not told about', () => {
    const { rerender } = render(<Form isPending={false} />)
    rerender(<Form isPending />)

    rerender(<Form isPending={false} />)

    expect(document.body).toHaveFocus()
  })

  it('returns focus only once per save', async () => {
    const { rerender, save } = await startSave()
    rerender(<Form isPending={false} />)
    act(() => {
      save.blur()
    })

    rerender(<Form isPending />)
    rerender(<Form isPending={false} />)

    expect(document.body).toHaveFocus()
  })
})
