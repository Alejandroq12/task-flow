import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TaskBoard } from '@/features/tasks/TaskBoard'
import { groupTasksByStatus } from '@/features/tasks/task-display'
import { makeFixtureTasks } from '@/test/fixtures'

vi.mock('@/lib/graphql-client', () => ({
  graphqlClient: { request: vi.fn() },
}))

function renderBoard() {
  render(<TaskBoard columns={groupTasksByStatus(makeFixtureTasks())} />)
}

const column = (name: string) => screen.getByRole('region', { name })

const toggle = (name: string) =>
  within(column(name)).getByRole('button', { name: new RegExp(`^${name}\\b`) })

describe('TaskBoard', () => {
  it('renders one named region per status, in board order', () => {
    renderBoard()
    const names = screen.getAllByRole('region').map((region) => region.getAttribute('aria-label'))
    expect(names).toEqual(['Backlog', 'To Do', 'In Progress', 'Done', 'Cancelled'])
  })

  it('shows the padded total and speaks the full count in each heading', () => {
    renderBoard()
    const heading = within(column('In Progress')).getByRole('heading', { level: 2 })
    expect(heading).toHaveTextContent('In Progress (02), 2 tasks')
    expect(toggle('In Progress')).toHaveAccessibleName(/2 tasks$/)
    expect(toggle('To Do')).toHaveAccessibleName(/1 task$/)
  })

  it('lists the cards of a column in display order', () => {
    renderBoard()
    const names = within(column('In Progress'))
      .getAllByRole('article')
      .map((card) => within(card).getByRole('heading', { level: 3 }).textContent)
    expect(names).toEqual(['Tesla', 'Samsung'])
  })

  it('shows an empty state instead of a list in an empty column', () => {
    renderBoard()
    const done = column('Done')
    expect(within(done).getByText('No tasks')).toBeInTheDocument()
    expect(within(done).queryByRole('list')).not.toBeInTheDocument()
  })

  it('collapses and expands a column from its heading, keeping the count', async () => {
    const user = userEvent.setup()
    renderBoard()
    const button = toggle('In Progress')
    expect(button).toHaveAttribute('aria-expanded', 'true')
    // Each card holds its own tag list, so find the column's list through the toggle.
    const controlled = document.getElementById(button.getAttribute('aria-controls') ?? '')
    expect(controlled?.tagName).toBe('UL')
    expect(controlled).toContainElement(screen.getByRole('heading', { name: 'Tesla' }))

    await user.click(button)
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(button).not.toHaveAttribute('aria-controls')
    expect(within(column('In Progress')).queryByRole('article')).not.toBeInTheDocument()
    expect(button).toHaveAccessibleName(/2 tasks$/)

    await user.keyboard('{Enter}')
    expect(button).toHaveAttribute('aria-expanded', 'true')
    expect(within(column('In Progress')).getAllByRole('article')).toHaveLength(2)
  })

  it('collapses columns independently', async () => {
    const user = userEvent.setup()
    renderBoard()
    await user.click(toggle('Backlog'))
    expect(within(column('Backlog')).queryByRole('article')).not.toBeInTheDocument()
    expect(within(column('To Do')).getByRole('article')).toBeInTheDocument()
  })
})
