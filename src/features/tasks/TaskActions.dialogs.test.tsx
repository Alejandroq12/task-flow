import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import { TaskActions } from '@/features/tasks/TaskActions'
import { makeFixtureTasks, mockApiResponses } from '@/test/fixtures'
import { renderWithProviders } from '@/test/render'
import type { ApiTask } from '@/features/tasks/types'

// Unlike TaskActions.test.tsx, these tests open the real dialogs, whose own
// focus handling decides where focus goes when they close.
vi.mock('@/lib/graphql-client', () => ({
  graphqlClient: { request: vi.fn() },
}))

// The edit form loads the users for its assignee picker.
beforeEach(() => {
  mockApiResponses()
})

function firstFixtureTask(): ApiTask {
  const [first] = makeFixtureTasks()
  if (first === undefined) throw new Error('Missing fixture task')
  return first
}

async function renderActions() {
  const { user } = renderWithProviders(<TaskActions task={firstFixtureTask()} />)
  const trigger = await screen.findByRole('button', { name: 'Task options for Slack' })
  return { user, trigger }
}

describe('TaskActions with the real dialogs', () => {
  it('returns focus to the options button when the delete dialog is dismissed', async () => {
    const { user, trigger } = await renderActions()
    await user.click(trigger)
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }))
    const goBack = screen.getByRole('button', { name: 'Go back' })
    expect(goBack).toHaveFocus()

    await user.click(goBack)
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
  })

  it('returns focus to the options button when Escape closes the delete dialog', async () => {
    const { user, trigger } = await renderActions()
    trigger.focus()
    await user.keyboard('{ArrowUp}{Enter}')
    expect(screen.getByRole('alertdialog', { name: 'Delete task' })).toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
  })

  it('returns focus to the options button when an unchanged edit is closed', async () => {
    const { user, trigger } = await renderActions()
    await user.click(trigger)
    await user.click(screen.getByRole('menuitem', { name: 'Edit' }))
    expect(screen.getByRole('dialog', { name: 'Edit task' })).toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Edit task' })).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
  })
})
