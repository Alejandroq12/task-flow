import { describe, expect, it } from 'vitest'
import {
  MAX_POSITION,
  formatDue,
  hasUnsavedChanges,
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
      { field: 'name', message: 'A task name is required.' },
      { field: 'estimate', message: 'An estimate is required.' },
      { field: 'dueDate', message: 'A due date is required.' },
      { field: 'position', message: 'Position must be a whole number from 0 to 2,147,483,647.' },
    ])
  })

  it('treats a whitespace-only title as missing', () => {
    expect(fieldsOf({ ...validValues, name: ' \t ' })).toEqual(['name'])
  })

  it.each(['2026-02-31', '2026-8-10', 'soon'])('rejects the malformed due date %j', (dueDate) => {
    expect(validateTaskForm({ ...validValues, dueDate }, { checkPosition: true })).toEqual([
      { field: 'dueDate', message: 'Choose a valid due date.' },
    ])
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

  it('returns a malformed day unchanged', () => {
    expect(formatDue('2026-02-31')).toBe('2026-02-31')
  })
})

describe('hasUnsavedChanges', () => {
  it('is false for the initial values', () => {
    expect(hasUnsavedChanges(validValues, { ...validValues })).toBe(false)
  })

  it('ignores whitespace around the title and the order of tags', () => {
    const initial: TaskFormValues = { ...validValues, tags: ['IOS', 'REACT'] }
    expect(
      hasUnsavedChanges(initial, { ...initial, name: '  Slack ', tags: ['REACT', 'IOS'] }),
    ).toBe(false)
  })

  it.each<[string, Partial<TaskFormValues>]>([
    ['name', { name: 'Slack v2' }],
    ['estimate', { estimate: 'FOUR' }],
    ['assignee', { assigneeId: 'user-1' }],
    ['due date', { dueDate: '2026-08-11' }],
    ['status', { status: 'DONE' }],
    ['position', { position: '4' }],
    ['tags', { tags: ['IOS'] }],
  ])('notices a changed %s', (_field, change) => {
    expect(hasUnsavedChanges(validValues, { ...validValues, ...change })).toBe(true)
  })

  it('ignores how the same position is written', () => {
    expect(hasUnsavedChanges(validValues, { ...validValues, position: '03' })).toBe(false)
    expect(hasUnsavedChanges(validValues, { ...validValues, position: ' 3 ' })).toBe(false)
  })

  it('notices a cleared position', () => {
    expect(
      hasUnsavedChanges({ ...validValues, position: '0' }, { ...validValues, position: '' }),
    ).toBe(true)
  })

  it('notices a swapped tag even when the count is unchanged', () => {
    expect(
      hasUnsavedChanges({ ...validValues, tags: ['IOS'] }, { ...validValues, tags: ['REACT'] }),
    ).toBe(true)
  })
})
