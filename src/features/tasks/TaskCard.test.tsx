import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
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

  it('scrolls itself into view only when it is the task just created', () => {
    requestScrollToTask(assignedTask.id)
    render(<TaskCard task={unassignedTask} />)
    expect(scrollIntoView).not.toHaveBeenCalled()
    render(<TaskCard task={assignedTask} />)
    expect(scrollIntoView).toHaveBeenCalledOnce()
  })
})
