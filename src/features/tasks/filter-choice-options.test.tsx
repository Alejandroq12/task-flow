import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { FilterChoiceOptions } from '@/features/tasks/filter-choice-options'

type Size = 'small' | 'large'

function renderOptions(selected: Size | null) {
  const onSelect = vi.fn<(option: Size | null) => void>()
  render(
    <FilterChoiceOptions<Size>
      options={['small', 'large']}
      selected={selected}
      labelOf={(option) => (option === 'small' ? 'Small' : 'Large')}
      onSelect={onSelect}
    />,
  )
  return { onSelect, user: userEvent.setup() }
}

describe('FilterChoiceOptions', () => {
  it('lists every option with its label, in order', () => {
    renderOptions(null)
    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual([
      'Small',
      'Large',
    ])
  })

  it('marks only the selected option as pressed', () => {
    renderOptions('large')
    expect(screen.getByRole('button', { name: 'Large' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Small' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('picks an unselected option', async () => {
    const { onSelect, user } = renderOptions('large')
    await user.click(screen.getByRole('button', { name: 'Small' }))
    expect(onSelect.mock.calls).toEqual([['small']])
  })

  it('clears the choice when the selected option is picked again', async () => {
    const { onSelect, user } = renderOptions('large')
    await user.click(screen.getByRole('button', { name: 'Large' }))
    expect(onSelect.mock.calls).toEqual([[null]])
  })

  it('can be picked from the keyboard', async () => {
    const { onSelect, user } = renderOptions(null)
    await user.tab()
    await user.keyboard('{Enter}')
    expect(onSelect.mock.calls).toEqual([['small']])
  })
})
