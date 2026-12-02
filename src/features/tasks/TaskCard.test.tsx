import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, within } from '@testing-library/react'
import { TaskCard } from '@/features/tasks/TaskCard'
import { requestScrollToTask } from '@/features/tasks/scroll-request'
import { makeFixtureTasks } from '@/test/fixtures'

const tasks = makeFixtureTasks()

function fixtureTask(index: number) {
  const task = tasks[index]
  if (task === undefined) throw new Error(`No fixture task at index ${String(index)}`)
  return task
}

const assignedTask = fixtureTask(0)
const unassignedTask = fixtureTask(1)
const laterTask = fixtureTask(2)

/** The due-date chip: the visible label plus its screen-reader prefix and hint. */
const dueChip = () => {
  const chip = document.querySelector('time')?.parentElement
  if (chip == null) throw new Error('No due date chip')
  return chip
}

// jsdom does not implement scrolling.
const scrollIntoView = vi.fn()

beforeEach(() => {
  Element.prototype.scrollIntoView = scrollIntoView
})

afterEach(() => {
  scrollIntoView.mockReset()
})

describe('TaskCard', () => {
  it('names the assignee in the avatar alt text', () => {
    render(<TaskCard task={assignedTask} />)
    expect(screen.getByRole('img', { name: 'Assigned to Jane Doe' })).toBeInTheDocument()
  })

  it('falls back to "Unassigned" without an assignee', () => {
    render(<TaskCard task={unassignedTask} />)
    expect(screen.getByRole('img', { name: 'Unassigned' })).toBeInTheDocument()
  })

  it('lists the tags', () => {
    render(<TaskCard task={assignedTask} />)
    const tags = within(screen.getByRole('list', { name: 'Tags' })).getAllByRole('listitem')
    expect(tags.map((tag) => tag.textContent)).toEqual(['IOS', 'ANDROID'])
  })

  it('omits the tag list for an untagged task', () => {
    render(<TaskCard task={{ ...assignedTask, tags: [] }} />)
    expect(screen.queryByRole('list', { name: 'Tags' })).not.toBeInTheDocument()
  })

  it('prefixes the due date for screen readers', () => {
    render(<TaskCard task={assignedTask} />)
    expect(screen.getByText('TODAY').parentElement).toHaveTextContent('Due TODAY')
  })

  it('is headed by the task name and shows the full name on hover', () => {
    render(<TaskCard task={assignedTask} />)
    const heading = screen.getByRole('heading', { level: 3, name: 'Slack' })
    expect(heading).toHaveAttribute('title', 'Slack')
    expect(screen.getByRole('article', { name: 'Slack' })).toContainElement(heading)
  })

  it('shows the point estimate', () => {
    render(<TaskCard task={assignedTask} />)
    expect(screen.getByText('4 Points')).toBeInTheDocument()
  })

  it('offers the task options menu', () => {
    render(<TaskCard task={assignedTask} />)
    expect(screen.getByRole('button', { name: 'Task options for Slack' })).toBeInTheDocument()
  })

  it('announces overdue and soon-due dates, and nothing for later ones', () => {
    const { unmount } = render(<TaskCard task={unassignedTask} />)
    expect(dueChip()).toHaveTextContent('Due YESTERDAY (overdue)')
    unmount()

    const today = render(<TaskCard task={assignedTask} />)
    expect(dueChip()).toHaveTextContent('Due TODAY (due soon)')
    today.unmount()

    render(<TaskCard task={laterTask} />)
    expect(dueChip()).not.toHaveTextContent(/overdue|due soon/)
  })

  it('does not flag a finished task as overdue', () => {
    render(<TaskCard task={{ ...unassignedTask, status: 'DONE' }} />)
    expect(dueChip()).toHaveTextContent('Due YESTERDAY')
    expect(dueChip()).not.toHaveTextContent('overdue')
  })

  it('shows a placeholder for an unreadable due date, without a hint', () => {
    render(<TaskCard task={{ ...unassignedTask, dueDate: 'not a date' }} />)
    expect(dueChip()).toHaveTextContent(/^Due NO DUE DATE$/)
  })

  it('exposes the exact due timestamp', () => {
    render(<TaskCard task={assignedTask} />)
    expect(document.querySelector('time')).toHaveAttribute('datetime', assignedTask.dueDate)
  })

  it('does not scroll without a pending request', () => {
    render(<TaskCard task={assignedTask} />)
    expect(scrollIntoView).not.toHaveBeenCalled()
  })

  it('scrolls itself into view only when it is the task just created', () => {
    requestScrollToTask(assignedTask.id)
    render(<TaskCard task={unassignedTask} />)
    expect(scrollIntoView).not.toHaveBeenCalled()
    render(<TaskCard task={assignedTask} />)
    expect(scrollIntoView).toHaveBeenCalledOnce()
  })

  it('marks itself as revealed only when it is the task just created', () => {
    requestScrollToTask(assignedTask.id)
    render(<TaskCard task={unassignedTask} />)
    expect(screen.getByRole('article', { name: 'Twitter' })).not.toHaveAttribute('data-revealed')
    render(<TaskCard task={assignedTask} />)
    expect(screen.getByRole('article', { name: 'Slack' })).toHaveAttribute('data-revealed')
  })
})

describe('TaskCard across midnight', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    vi.setSystemTime(new Date(2026, 7, 6, 23, 59, 0))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('relabels its due date when the day changes, without a new task', () => {
    const dueToday = { ...assignedTask, dueDate: new Date(2026, 7, 6, 12, 0).toISOString() }
    render(<TaskCard task={dueToday} />)
    expect(dueChip()).toHaveTextContent('Due TODAY (due soon)')

    act(() => {
      vi.advanceTimersByTime(61_000)
    })
    expect(dueChip()).toHaveTextContent('Due YESTERDAY (overdue)')
  })
})
