import { describe, expect, it } from 'vitest'
import {
  MAX_POSITION,
  formatDue,
  validateTaskForm,
  type TaskFormValues,
} from '@/features/tasks/task-form-values'

const validValues: TaskFormValues = {
  name: 'Slack',
  estimate: 'TWO',
  assigneeId: null,
  tags: [],
  dueDate: '2026-08-10',
  status: 'BACKLOG',
  position: '3',
}

const fieldsOf = (values: TaskFormValues, checkPosition = true) =>
  validateTaskForm(values, { checkPosition }).map((issue) => issue.field)

describe('validateTaskForm', () => {
  it('accepts complete values', () => {
    expect(validateTaskForm(validValues, { checkPosition: true })).toEqual([])
  })

  it('reports every missing field in form order', () => {
    expect(
      validateTaskForm(
        { ...validValues, name: '', estimate: null, dueDate: '', position: '' },
        { checkPosition: true },
      ),
    ).toEqual([
      { field: 'name', message: 'A task title is required.' },
      { field: 'estimate', message: 'An estimate is required.' },
      { field: 'dueDate', message: 'A due date is required.' },
      { field: 'position', message: 'Position must be a whole number from 0 to 2,147,483,647.' },
    ])
  })

  it('treats a whitespace-only title as missing', () => {
    expect(fieldsOf({ ...validValues, name: ' \t ' })).toEqual(['name'])
  })

  it.each(['', ' ', '-1', '1.5', 'abc', String(MAX_POSITION + 1)])(
    'rejects the position %j',
    (position) => {
      expect(fieldsOf({ ...validValues, position })).toEqual(['position'])
    },
  )

  it.each(['0', '42', String(MAX_POSITION)])('accepts the position %j', (position) => {
    expect(fieldsOf({ ...validValues, position })).toEqual([])
  })

  it('ignores the position when the form does not show it', () => {
    expect(fieldsOf({ ...validValues, position: '' }, false)).toEqual([])
  })
})

describe('formatDue', () => {
  it('abbreviates long month names with a period', () => {
    expect(formatDue('2026-01-05')).toBe('Jan. 5 2026')
  })

  it('leaves short month names without a period', () => {
    expect(formatDue('2026-05-31')).toBe('May 31 2026')
  })
})
