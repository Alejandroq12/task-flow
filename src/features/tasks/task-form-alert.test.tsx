import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { TaskFormAlert } from '@/features/tasks/task-form-alert'

const messageId = (field: string) => `form-${field}-message`

describe('TaskFormAlert', () => {
  it('lists each issue under the id its field points at, in order', () => {
    render(
      <TaskFormAlert
        issues={[
          { field: 'name', message: 'A task name is required.' },
          { field: 'dueDate', message: 'A due date is required.' },
        ]}
        errorMessage="The task could not be created."
        messageId={messageId}
      />,
    )

    const alert = screen.getByRole('alert')
    const items = within(alert).getAllByRole('listitem')
    expect(items.map((item) => [item.id, item.textContent])).toEqual([
      ['form-name-message', 'A task name is required.'],
      ['form-dueDate-message', 'A due date is required.'],
    ])
    expect(alert).not.toHaveTextContent('The task could not be created.')
  })

  it('shows the save error when there are no issues to list', () => {
    render(
      <TaskFormAlert
        issues={[]}
        errorMessage="The task could not be created."
        messageId={messageId}
      />,
    )

    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('The task could not be created.')
    expect(within(alert).queryByRole('list')).not.toBeInTheDocument()
  })
})
