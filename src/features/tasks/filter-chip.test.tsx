import { describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { FilterChip, FilterOption } from '@/features/tasks/filter-chip'

function renderChip(props: Partial<Parameters<typeof FilterChip>[0]> = {}) {
  const handlers = {
    onToggle: vi.fn(),
    onDismiss: vi.fn(),
    onClear: vi.fn(),
  }
  render(
    <>
      <FilterChip
        name="Status"
        label="Status"
        active={false}
        expanded={false}
        {...handlers}
        {...props}
      >
        <button type="button">Inside</button>
      </FilterChip>
      <button type="button">Outside</button>
    </>,
  )
  return { ...handlers, user: userEvent.setup() }
}

describe('FilterChip', () => {
  it('links the chip to its panel only while expanded', () => {
    renderChip({ expanded: true })
    const chip = screen.getByRole('button', { name: 'Status', expanded: true })
    const panelId = chip.getAttribute('aria-controls')
    expect(panelId).not.toBeNull()
    expect(screen.getByRole('button', { name: 'Inside' }).parentElement).toHaveAttribute(
      'id',
      panelId,
    )
  })

  it('renders no panel and no aria-controls while collapsed', () => {
    renderChip()
    expect(screen.getByRole('button', { name: 'Status' })).not.toHaveAttribute('aria-controls')
    expect(screen.queryByRole('button', { name: 'Inside' })).not.toBeInTheDocument()
  })

  it('reports clicks on the chip as toggles', async () => {
    const { onToggle, user } = renderChip()
    await user.click(screen.getByRole('button', { name: 'Status' }))
    expect(onToggle).toHaveBeenCalledOnce()
  })

  it('prefixes an active value with the filter name for screen readers', () => {
    renderChip({ active: true, label: 'Done' })
    expect(screen.getByRole('button', { name: 'Status: Done' })).toBeInTheDocument()
  })

  it('dismisses when focus moves outside the chip and panel', async () => {
    const { onDismiss, user } = renderChip({ expanded: true })
    await user.click(screen.getByRole('button', { name: 'Inside' }))
    expect(onDismiss).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Outside' }))
    expect(onDismiss).toHaveBeenCalledOnce()
  })

  it('stays open when focus is lost to nothing, as on a click on empty panel space', () => {
    const { onDismiss } = renderChip({ expanded: true })
    const inside = screen.getByRole('button', { name: 'Inside' })
    act(() => {
      inside.focus()
    })
    act(() => {
      inside.blur()
    })
    expect(onDismiss).not.toHaveBeenCalled()
  })

  it('keeps focus inside the panel on a click on its empty space', async () => {
    const { onDismiss, user } = renderChip({ expanded: true })
    const panel = screen.getByRole('button', { name: 'Inside' }).parentElement
    if (panel === null) throw new Error('panel not rendered')
    await user.click(screen.getByRole('button', { name: 'Inside' }))
    await user.click(panel)
    expect(panel).toHaveFocus()
    expect(onDismiss).not.toHaveBeenCalled()
  })

  it('does not make the panel itself a Tab stop', async () => {
    const { user } = renderChip({ expanded: true })
    await user.click(screen.getByRole('button', { name: 'Status', expanded: true }))
    await user.tab()
    expect(screen.getByRole('button', { name: 'Inside' })).toHaveFocus()
  })

  it('does not dismiss a collapsed chip when focus leaves it', async () => {
    const { onDismiss, user } = renderChip()
    await user.click(screen.getByRole('button', { name: 'Status' }))
    await user.click(screen.getByRole('button', { name: 'Outside' }))
    expect(onDismiss).not.toHaveBeenCalled()
  })

  it('offers a remove button only while active', () => {
    renderChip({ active: true, label: 'Done' })
    expect(screen.getByRole('button', { name: 'Remove status filter' })).toBeInTheDocument()
  })

  it('has no remove button while inactive', () => {
    renderChip()
    expect(screen.queryByRole('button', { name: /remove/i })).not.toBeInTheDocument()
  })

  it('has no remove button without a clear handler', () => {
    renderChip({ onClear: undefined, active: true, label: 'Done' })
    expect(screen.queryByRole('button', { name: /remove/i })).not.toBeInTheDocument()
  })

  it('clears and moves focus to the chip from the remove button', async () => {
    const { onClear, user } = renderChip({ active: true, label: 'Done' })
    await user.click(screen.getByRole('button', { name: 'Remove status filter' }))
    expect(onClear).toHaveBeenCalledOnce()
    expect(screen.getByRole('button', { name: 'Status: Done' })).toHaveFocus()
  })

  it('tabs from the open chip into its panel, then dismisses at the remove button', async () => {
    const { onDismiss, user } = renderChip({ active: true, label: 'Done', expanded: true })
    await user.click(screen.getByRole('button', { name: 'Status: Done' }))
    await user.tab()
    expect(screen.getByRole('button', { name: 'Inside' })).toHaveFocus()
    expect(onDismiss).not.toHaveBeenCalled()

    await user.tab()
    expect(screen.getByRole('button', { name: 'Remove status filter' })).toHaveFocus()
    expect(onDismiss).toHaveBeenCalledOnce()
  })

  it('signals intent when the pointer moves over the chip or it takes focus', async () => {
    const onIntent = vi.fn()
    const { user } = renderChip({ onIntent })
    await user.hover(screen.getByRole('button', { name: 'Status' }))
    expect(onIntent).toHaveBeenCalledTimes(1)

    await user.tab()
    expect(screen.getByRole('button', { name: 'Status' })).toHaveFocus()
    expect(onIntent).toHaveBeenCalledTimes(2)
  })

  it('accepts a custom remove label', () => {
    renderChip({ active: true, label: 'Newest first', clearLabel: 'Reset sort order' })
    expect(screen.getByRole('button', { name: 'Reset sort order' })).toBeInTheDocument()
  })
})

describe('FilterOption', () => {
  it('exposes its selection as a pressed state and reports clicks', async () => {
    const onSelect = vi.fn()
    render(
      <FilterOption selected onSelect={onSelect}>
        To Do
      </FilterOption>,
    )
    const option = screen.getByRole('button', { name: 'To Do' })
    expect(option).toHaveAttribute('aria-pressed', 'true')
    await userEvent.setup().click(option)
    expect(onSelect).toHaveBeenCalledOnce()
  })

  it('is not pressed when unselected', () => {
    render(
      <FilterOption selected={false} onSelect={vi.fn()}>
        Done
      </FilterOption>,
    )
    expect(screen.getByRole('button', { name: 'Done' })).toHaveAttribute('aria-pressed', 'false')
  })
})

/** A chip that really opens and closes, for the arrow-key behaviour. */
function StatefulChip({ popup, selected = false }: { popup?: 'dialog'; selected?: boolean }) {
  const [expanded, setExpanded] = useState(false)
  return (
    <FilterChip
      name="Status"
      label="Status"
      active={false}
      popup={popup}
      expanded={expanded}
      onToggle={() => {
        setExpanded((open) => !open)
      }}
      onDismiss={() => {
        setExpanded(false)
      }}
    >
      <button type="button">First</button>
      <button type="button" aria-pressed={selected}>
        Middle
      </button>
      <button type="button">Last</button>
    </FilterChip>
  )
}

async function focusStatefulChip(props: Parameters<typeof StatefulChip>[0] = {}) {
  render(<StatefulChip {...props} />)
  const user = userEvent.setup()
  await user.tab()
  return user
}

describe('FilterChip arrow keys', () => {
  it('opens the panel on ArrowDown and focuses the first option', async () => {
    const user = await focusStatefulChip()
    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('button', { name: 'Status', expanded: true })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'First' })).toHaveFocus()
  })

  it('opens the panel on ArrowUp and focuses the last option', async () => {
    const user = await focusStatefulChip()
    await user.keyboard('{ArrowUp}')
    expect(screen.getByRole('button', { name: 'Last' })).toHaveFocus()
  })

  it('starts on the selected option when there is one', async () => {
    const user = await focusStatefulChip({ selected: true })
    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('button', { name: 'Middle' })).toHaveFocus()
  })

  it('moves into an already open panel without closing it', async () => {
    const user = await focusStatefulChip()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('button', { name: 'Status', expanded: true })).toHaveFocus()

    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('button', { name: 'First' })).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Status', expanded: true })).toBeInTheDocument()
  })

  it('only opens a dialog chip, leaving focus to its picker', async () => {
    const user = await focusStatefulChip({ popup: 'dialog' })
    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('button', { name: 'Status', expanded: true })).toHaveFocus()
  })

  it('leaves modified arrows alone', async () => {
    const user = await focusStatefulChip()
    await user.keyboard('{Alt>}{ArrowDown}{/Alt}')
    expect(screen.getByRole('button', { name: 'Status', expanded: false })).toHaveFocus()
    expect(screen.queryByRole('button', { name: 'First' })).not.toBeInTheDocument()
  })
})
