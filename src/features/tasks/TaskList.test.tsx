import { useState, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClientProvider } from '@tanstack/react-query'
import { NotificationsProvider } from '@/components/ui/notifications'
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

/** Renders the fixture tasks and returns them, timestamps included. */
function renderList() {
  const tasks = makeFixtureTasks()
  render(<TaskList columns={groupTasksByStatus(tasks)} />)
  return tasks
}

/** A task's row and its data cells after the row header. */
function cellsOf(taskName: string) {
  const header = screen.getByRole('rowheader', { name: taskName })
  const row = header.closest<HTMLElement>('[role="row"]')
  if (row === null) throw new Error(`No row for ${taskName}`)
  const cells = within(row).getAllByRole('cell')
  const cell = (index: number) => {
    const found = cells[index]
    if (found === undefined) throw new Error(`Row ${taskName} has no cell ${String(index)}`)
    return found
  }
  return {
    row,
    tags: cell(0),
    estimate: cell(1),
    assignee: cell(2),
    due: cell(3),
    actions: cell(4),
  }
}

const groupToggle = (title: string) =>
  within(screen.getByRole('rowgroup', { name: title })).getByRole('button', {
    name: new RegExp(`^${title}\\b`),
  })

describe('TaskList structure', () => {
  it('is a table with one column header per field', () => {
    renderList()
    const table = screen.getByRole('table', { name: 'Tasks' })
    const headers = within(table).getAllByRole('columnheader')
    expect(headers.map((header) => header.textContent)).toEqual([
      '# Task Name',
      'Task Tags',
      'Estimate',
      'Task Assign Name',
      'Due Date',
      'Actions',
    ])
    expect(headers[0]).toHaveAccessibleName('Task Name')
  })

  it('groups rows by status, in board order, with spoken counts', () => {
    renderList()
    const groups = screen.getAllByRole('rowgroup').map((group) => group.getAttribute('aria-label'))
    expect(groups).toEqual(['Backlog', 'To Do', 'In Progress', 'Done', 'Cancelled'])
    expect(groupToggle('In Progress')).toHaveAccessibleName(/2 tasks$/)
    expect(groupToggle('Backlog')).toHaveAccessibleName(/1 task$/)
  })

  it('orders rows within a group and keeps the row number out of the task name', () => {
    renderList()
    const group = screen.getByRole('rowgroup', { name: 'In Progress' })
    const names = within(group)
      .getAllByRole('rowheader')
      .map((header) => header.textContent)
    expect(names).toEqual(['01Tesla', '02Samsung'])
    expect(within(group).getByRole('rowheader', { name: 'Tesla' })).toBeInTheDocument()
  })

  it('shows a placeholder row in an empty group', () => {
    renderList()
    const done = screen.getByRole('rowgroup', { name: 'Done' })
    expect(within(done).getByText('No tasks')).toHaveAttribute('role', 'cell')
  })
})

describe('TaskList rows', () => {
  it('shows the first tag and summarises the rest', () => {
    renderList()
    const { tags } = cellsOf('Slack')
    expect(within(tags).getByText('IOS')).toBeInTheDocument()
    expect(tags).toHaveTextContent('+1 more: ANDROID')
  })

  it('counts and names every tag after the first', () => {
    const threeTags: ApiTask['tags'] = ['IOS', 'REACT', 'NODE_JS']
    const tasks = makeFixtureTasks().map((task) =>
      task.name === 'Slack' ? { ...task, tags: threeTags } : task,
    )
    render(<TaskList columns={groupTasksByStatus(tasks)} />)
    const { tags } = cellsOf('Slack')
    expect(tags).toHaveTextContent('IOS+2 more: REACT, NODE JS')
    expect(within(tags).getByText('+2')).toHaveAttribute('title', 'REACT, NODE JS')
  })

  it('leaves the tags cell empty for an untagged task', () => {
    const tasks = makeFixtureTasks().map((task) =>
      task.name === 'Slack' ? { ...task, tags: [] } : task,
    )
    render(<TaskList columns={groupTasksByStatus(tasks)} />)
    expect(cellsOf('Slack').tags).toBeEmptyDOMElement()
  })

  it('shows a single tag without a summary', () => {
    renderList()
    expect(cellsOf('Twitter').tags).toHaveTextContent(/^REACT$/)
  })

  it('shows the estimate and the assignee', () => {
    renderList()
    const { estimate, assignee } = cellsOf('Slack')
    expect(estimate).toHaveTextContent('4 Points')
    expect(assignee).toHaveTextContent('Jane Doe')
  })

  it('marks a task without an assignee as unassigned', () => {
    renderList()
    expect(cellsOf('Twitter').assignee).toHaveTextContent('Unassigned')
  })

  it('announces overdue and soon-due dates', () => {
    renderList()
    expect(cellsOf('Twitter').due).toHaveTextContent('Yesterday (overdue)')
    expect(cellsOf('Slack').due).toHaveTextContent('Today (due soon)')
    expect(cellsOf('Samsung').due).not.toHaveTextContent(/overdue|due soon/)
  })

  it('does not flag a finished task as overdue', () => {
    const tasks = makeFixtureTasks().map((task) =>
      task.name === 'Twitter' ? { ...task, status: 'CANCELLED' as const } : task,
    )
    render(<TaskList columns={groupTasksByStatus(tasks)} />)
    const { due } = cellsOf('Twitter')
    expect(due).toHaveTextContent('Yesterday')
    expect(due).not.toHaveTextContent('overdue')
  })

  it('writes dated labels in title case', () => {
    const tasks = makeFixtureTasks().map((task) =>
      task.name === 'Samsung' ? { ...task, dueDate: new Date(2031, 7, 6, 12).toISOString() } : task,
    )
    render(<TaskList columns={groupTasksByStatus(tasks)} />)
    expect(cellsOf('Samsung').due).toHaveTextContent(/^6 August, 2031$/)
  })

  it('shows a placeholder for an unreadable due date', () => {
    const tasks = makeFixtureTasks().map((task) =>
      task.name === 'Samsung' ? { ...task, dueDate: 'not a date' } : task,
    )
    render(<TaskList columns={groupTasksByStatus(tasks)} />)
    expect(cellsOf('Samsung').due).toHaveTextContent(/^No Due Date$/)
  })

  it('exposes the exact due timestamp', () => {
    const [slack] = renderList()
    const time = cellsOf('Slack').due.querySelector('time')
    expect(time).toHaveAttribute('datetime', slack?.dueDate)
  })

  it('offers the task options menu for every row', () => {
    renderList()
    const { actions } = cellsOf('Tesla')
    const trigger = within(actions).getByRole('button', { name: 'Task options for Tesla' })
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu')
  })
})

describe('TaskList groups', () => {
  it('collapses and expands a group from its heading', async () => {
    const user = userEvent.setup()
    renderList()
    const toggle = groupToggle('In Progress')
    expect(toggle).toHaveAttribute('aria-expanded', 'true')

    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('rowheader', { name: 'Tesla' })).not.toBeInTheDocument()
    expect(screen.getByRole('rowheader', { name: 'Slack' })).toBeInTheDocument()

    await user.keyboard('{Enter}')
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('rowheader', { name: 'Tesla' })).toBeInTheDocument()
  })

  it('hides the empty placeholder of a collapsed group', async () => {
    const user = userEvent.setup()
    renderList()
    await user.click(groupToggle('Done'))
    const done = screen.getByRole('rowgroup', { name: 'Done' })
    expect(within(done).queryByText('No tasks')).not.toBeInTheDocument()
  })
})

/** The fixture tasks plus a new Backlog task, as a refetch after creating it returns them. */
function withCreatedTask(tasks: ApiTask[]): ApiTask[] {
  const [template] = tasks
  if (template === undefined) throw new Error('Missing fixture task')
  return [...tasks, { ...template, id: 'task-new', name: 'Created', position: 2 }]
}

describe('TaskList scrolling', () => {
  it('reopens a collapsed group to show and scroll to a task just created in it', async () => {
    const user = userEvent.setup()
    const tasks = makeFixtureTasks()
    const { rerender } = render(<TaskList columns={groupTasksByStatus(tasks)} />)
    await user.click(groupToggle('Backlog'))

    requestScrollToTask('task-new')
    rerender(<TaskList columns={groupTasksByStatus(withCreatedTask(tasks))} />)

    expect(groupToggle('Backlog')).toHaveAttribute('aria-expanded', 'true')
    expect(scrollIntoView).toHaveBeenCalledOnce()
    expect(scrollIntoView.mock.contexts[0]).toBe(cellsOf('Created').row)
  })

  it('scrolls only the row of the task just created into view', () => {
    requestScrollToTask('task-3')
    renderList()
    expect(scrollIntoView).toHaveBeenCalledOnce()
    expect(scrollIntoView.mock.contexts[0]).toBe(cellsOf('Samsung').row)
  })

  it('marks only the row of the task just created as revealed', () => {
    requestScrollToTask('task-3')
    renderList()
    expect(cellsOf('Samsung').row).toHaveAttribute('data-revealed')
    expect(cellsOf('Tesla').row).not.toHaveAttribute('data-revealed')
  })
})

describe('TaskList across midnight', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    vi.setSystemTime(new Date(2026, 7, 6, 23, 59, 0))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('relabels unchanged rows when the day changes', () => {
    const tasks = makeFixtureTasks().map((task) =>
      task.name === 'Slack'
        ? { ...task, dueDate: new Date(2026, 7, 6, 12, 0).toISOString() }
        : task,
    )
    render(<TaskList columns={groupTasksByStatus(tasks)} />)
    expect(cellsOf('Slack').due).toHaveTextContent('Today (due soon)')

    act(() => {
      vi.advanceTimersByTime(61_000)
    })
    expect(cellsOf('Slack').due).toHaveTextContent('Yesterday (overdue)')
  })
})

describe('TaskList dialogs', () => {
  // What the real delete dialog needs; it sends nothing unless confirmed.
  function Providers({ children }: { children: ReactNode }) {
    const [queryClient] = useState(createTestQueryClient)
    return (
      <QueryClientProvider client={queryClient}>
        <NotificationsProvider>{children}</NotificationsProvider>
      </QueryClientProvider>
    )
  }

  it('keeps a dialog open when its row leaves and then focuses the next row', async () => {
    const user = userEvent.setup()
    const tasks = makeFixtureTasks()
    const { rerender } = render(<TaskList columns={groupTasksByStatus(tasks)} />, {
      wrapper: Providers,
    })
    await user.click(screen.getByRole('button', { name: 'Task options for Slack' }))
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }))

    // Someone else deleted the task meanwhile; a refetch drops its row.
    rerender(<TaskList columns={groupTasksByStatus(tasks.filter((t) => t.id !== 'task-1'))} />)
    expect(screen.queryByRole('rowheader', { name: 'Slack' })).not.toBeInTheDocument()
    expect(screen.getByRole('alertdialog', { name: 'Delete task' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Go back' }))
    expect(screen.getByRole('button', { name: 'Task options for Twitter' })).toHaveFocus()
  })
})
