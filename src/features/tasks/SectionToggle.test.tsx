import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SectionToggle } from '@/features/tasks/SectionToggle'

function renderToggle(props: { expanded?: boolean; count?: number; controls?: string } = {}) {
  const onToggle = vi.fn()
  render(
    <SectionToggle
      title="In Progress"
      count={props.count ?? 2}
      expanded={props.expanded ?? true}
      controls={props.controls}
      onToggle={onToggle}
    />,
  )
  return { onToggle, button: screen.getByRole('button') }
}

describe('SectionToggle', () => {
  it('is a level-two heading showing the padded count', () => {
    renderToggle({ count: 3 })
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('In Progress (03)')
  })

  it('speaks the status and full count without the padded digits', () => {
    const { button } = renderToggle({ count: 1 })
    expect(button).toHaveAccessibleName('In Progress, 1 task')
  })

  it('reports its state and points at the content only while it is shown', () => {
    const { button } = renderToggle({ controls: 'lane' })
    expect(button).toHaveAttribute('aria-expanded', 'true')
    expect(button).toHaveAttribute('aria-controls', 'lane')
  })

  it('drops aria-controls while collapsed, keeping the count', () => {
    const { button } = renderToggle({ expanded: false, controls: 'lane' })
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(button).not.toHaveAttribute('aria-controls')
    expect(button).toHaveAccessibleName('In Progress, 2 tasks')
  })

  it('toggles on click, Enter and Space', async () => {
    const user = userEvent.setup()
    const { onToggle, button } = renderToggle()
    await user.click(button)
    await user.keyboard('{Enter}')
    await user.keyboard(' ')
    expect(onToggle).toHaveBeenCalledTimes(3)
  })
})
