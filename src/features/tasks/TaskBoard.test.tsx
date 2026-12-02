import { useState, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClientProvider } from '@tanstack/react-query'
import { NotificationsProvider } from '@/components/ui/notifications'
import { TaskBoard } from '@/features/tasks/TaskBoard'
import { TaskList } from '@/features/tasks/TaskList'
import { groupTasksByStatus } from '@/features/tasks/task-display'
import { requestScrollToTask } from '@/features/tasks/scroll-request'
import { makeFixtureTasks } from '@/test/fixtures'
import { createTestQueryClient } from '@/test/query'
import type { ApiTask } from '@/features/tasks/types'

vi.mock('@/lib/graphql-client', () => ({
  graphqlClient: { request: vi.fn() },
}))

// jsdom does not implement scrolling.
const scrollIntoView = vi.fn()

beforeEach(() => {
  Element.prototype.scrollIntoView = scrollIntoView
})

afterEach(() => {
  scrollIntoView.mockReset()
  // Collapsed sections are remembered for the session; start every test expanded.
  sessionStorage.clear()
})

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

  it('points the toggle of an empty column at its empty state', () => {
    renderBoard()
    const controls = toggle('Done').getAttribute('aria-controls')
    expect(controls).not.toBeNull()
    expect(document.getElementById(controls ?? '')).toHaveTextContent('No tasks')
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

  it('keeps a collapsed column collapsed in the list view and on return', async () => {
    const user = userEvent.setup()
    const columns = groupTasksByStatus(makeFixtureTasks())
    const { rerender } = render(<TaskBoard columns={columns} />)
    await user.click(toggle('Backlog'))

    rerender(<TaskList columns={columns} />)
    const group = screen.getByRole('rowgroup', { name: 'Backlog' })
    expect(within(group).getByRole('button', { expanded: false })).toBeInTheDocument()
    expect(screen.queryByRole('rowheader', { name: 'Slack' })).not.toBeInTheDocument()

    rerender(<TaskBoard columns={columns} />)
    expect(toggle('Backlog')).toHaveAttribute('aria-expanded', 'false')
    expect(toggle('To Do')).toHaveAttribute('aria-expanded', 'true')
  })
})

/** The fixture tasks plus a new Backlog task, as a refetch after creating it returns them. */
function withCreatedTask(tasks: ApiTask[]): ApiTask[] {
  const [template] = tasks
  if (template === undefined) throw new Error('Missing fixture task')
  return [...tasks, { ...template, id: 'task-new', name: 'Created', position: 2 }]
}

describe('TaskBoard new tasks', () => {
  it('reopens a collapsed column to show and scroll to a task just created in it', async () => {
    const user = userEvent.setup()
    const tasks = makeFixtureTasks()
    const { rerender } = render(<TaskBoard columns={groupTasksByStatus(tasks)} />)
    await user.click(toggle('Backlog'))

    requestScrollToTask('task-new')
    rerender(<TaskBoard columns={groupTasksByStatus(withCreatedTask(tasks))} />)

    expect(toggle('Backlog')).toHaveAttribute('aria-expanded', 'true')
    expect(within(column('Backlog')).getByRole('heading', { name: 'Created' })).toBeInTheDocument()
    expect(scrollIntoView).toHaveBeenCalledOnce()
  })

  it('keeps other collapsed columns closed', async () => {
    const user = userEvent.setup()
    const tasks = makeFixtureTasks()
    const { rerender } = render(<TaskBoard columns={groupTasksByStatus(tasks)} />)
    await user.click(toggle('To Do'))

    requestScrollToTask('task-new')
    rerender(<TaskBoard columns={groupTasksByStatus(withCreatedTask(tasks))} />)

    expect(toggle('To Do')).toHaveAttribute('aria-expanded', 'false')
    expect(scrollIntoView).toHaveBeenCalledOnce()
  })
})

describe('TaskBoard dialogs', () => {
  // What the real delete dialog needs; it sends nothing unless confirmed.
  function Providers({ children }: { children: ReactNode }) {
    const [queryClient] = useState(createTestQueryClient)
    return (
      <QueryClientProvider client={queryClient}>
        <NotificationsProvider>{children}</NotificationsProvider>
      </QueryClientProvider>
    )
  }

  it('keeps a dialog open while a refetch moves its task to another column', async () => {
    const user = userEvent.setup()
    const tasks = makeFixtureTasks()
    const { rerender } = render(<TaskBoard columns={groupTasksByStatus(tasks)} />, {
      wrapper: Providers,
    })
    await user.click(
      within(column('Backlog')).getByRole('button', { name: 'Task options for Slack' }),
    )
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }))

    // Someone else marked the task done meanwhile.
    const moved = tasks.map((task) =>
      task.id === 'task-1' ? { ...task, status: 'DONE' as const } : task,
    )
    rerender(<TaskBoard columns={groupTasksByStatus(moved)} />)
    expect(within(column('Done')).getByRole('heading', { name: 'Slack' })).toBeInTheDocument()
    expect(screen.getByRole('alertdialog', { name: 'Delete task' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Go back' }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(
      within(column('Done')).getByRole('button', { name: 'Task options for Slack' }),
    ).toHaveFocus()
  })
})
