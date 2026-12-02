import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  dueDateToIso,
  dueHint,
  dueInfo,
  groupTasksByStatus,
  POINT_ESTIMATES,
  POINTS,
  pointsLabel,
  statusTitle,
  TAG_META,
  tagToneClasses,
  TASK_TAGS,
  taskCountLabel,
  taskDueInfo,
  twoDigits,
} from '@/features/tasks/task-display'
import type { ApiTask } from '@/features/tasks/types'

const task = (overrides: Partial<ApiTask>): ApiTask => ({
  id: 'task',
  name: 'Task',
  dueDate: '2026-08-06T12:00:00.000Z',
  pointEstimate: 'ONE',
  position: 1,
  createdAt: '2026-08-01T10:00:00.000Z',
  status: 'TODO',
  tags: [],
  creator: { id: 'user-1' },
  assignee: null,
  ...overrides,
})

describe('groupTasksByStatus', () => {
  it('returns every column in board order, even when empty', () => {
    expect(groupTasksByStatus([]).map((column) => column.status)).toEqual([
      'BACKLOG',
      'TODO',
      'IN_PROGRESS',
      'DONE',
      'CANCELLED',
    ])
  })

  it('sorts by position, then by creation time', () => {
    const columns = groupTasksByStatus([
      task({ id: 'late', position: 2 }),
      task({ id: 'newer', position: 1, createdAt: '2026-08-03T00:00:00.000Z' }),
      task({ id: 'older', position: 1, createdAt: '2026-08-02T00:00:00.000Z' }),
      task({ id: 'done', status: 'DONE' }),
    ])
    const todo = columns.find((column) => column.status === 'TODO')
    expect(todo?.tasks.map((item) => item.id)).toEqual(['older', 'newer', 'late'])
    expect(columns.find((column) => column.status === 'DONE')?.tasks).toHaveLength(1)
  })
})

describe('groupTasksByStatus input', () => {
  it('leaves the cached task array untouched', () => {
    const tasks = [task({ id: 'b', position: 2 }), task({ id: 'a', position: 1 })]
    groupTasksByStatus(tasks)
    expect(tasks.map((item) => item.id)).toEqual(['b', 'a'])
  })
})

describe('statusTitle', () => {
  it('matches the board column titles', () => {
    expect(statusTitle('IN_PROGRESS')).toBe('In Progress')
    expect(statusTitle('TODO')).toBe('To Do')
    for (const column of groupTasksByStatus([])) {
      expect(statusTitle(column.status)).toBe(column.title)
    }
  })
})

describe('pointsLabel', () => {
  it('pluralises every estimate except one', () => {
    expect(pointsLabel('ZERO')).toBe('0 Points')
    expect(pointsLabel('ONE')).toBe('1 Point')
    expect(pointsLabel('EIGHT')).toBe('8 Points')
  })
})

describe('picker options', () => {
  it('lists point estimates in ascending order', () => {
    const points = POINT_ESTIMATES.map((estimate) => POINTS[estimate])
    expect(points).toEqual(points.toSorted((a, b) => a - b))
    expect(POINT_ESTIMATES).toHaveLength(5)
  })

  it('lists every tag once, each with a label and a styled tone', () => {
    expect(TASK_TAGS).toEqual(['IOS', 'ANDROID', 'REACT', 'NODE_JS', 'RAILS'])
    for (const tag of TASK_TAGS) {
      expect(TAG_META[tag].label).not.toBe('')
      expect(tagToneClasses[TAG_META[tag].tone]).toBeTruthy()
    }
  })

  it('spells NODE_JS with a space for display', () => {
    expect(TAG_META.NODE_JS.label).toBe('NODE JS')
  })
})

describe('twoDigits', () => {
  it('pads single digits only', () => {
    expect(twoDigits(0)).toBe('00')
    expect(twoDigits(3)).toBe('03')
    expect(twoDigits(12)).toBe('12')
    expect(twoDigits(120)).toBe('120')
  })
})

describe('taskCountLabel', () => {
  it('uses the singular only for exactly one task', () => {
    expect(taskCountLabel(0)).toBe('0 tasks')
    expect(taskCountLabel(1)).toBe('1 task')
    expect(taskCountLabel(12)).toBe('12 tasks')
  })
})

describe('dueDateToIso', () => {
  it('stores the calendar day at noon UTC', () => {
    expect(dueDateToIso('2026-08-06')).toBe('2026-08-06T12:00:00.000Z')
  })
})

describe('dueInfo', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 7, 6, 9, 0))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  const at = (day: number) => new Date(2026, 7, day, 15, 0).toISOString()

  it('labels today and yesterday', () => {
    expect(dueInfo(at(6))).toEqual({ label: 'TODAY', overdue: false, tone: 'tertiary' })
    expect(dueInfo(at(5))).toEqual({ label: 'YESTERDAY', overdue: true, tone: 'primary' })
  })

  it('warns two days ahead and calms down after that', () => {
    expect(dueInfo(at(8)).tone).toBe('tertiary')
    expect(dueInfo(at(9))).toEqual({ label: '9 AUGUST, 2026', overdue: false, tone: 'secondary' })
  })

  it('shows tomorrow as a dated warning rather than a relative label', () => {
    expect(dueInfo(at(7))).toEqual({ label: '7 AUGUST, 2026', overdue: false, tone: 'tertiary' })
  })

  it('ignores the time of day when comparing days', () => {
    expect(dueInfo(new Date(2026, 7, 6, 0, 0).toISOString()).label).toBe('TODAY')
    expect(dueInfo(new Date(2026, 7, 6, 23, 59).toISOString()).label).toBe('TODAY')
    expect(dueInfo(new Date(2026, 7, 5, 23, 59).toISOString()).label).toBe('YESTERDAY')
  })

  it('includes the year for dates in another year', () => {
    expect(dueInfo(new Date(2027, 0, 1, 12, 0).toISOString())).toEqual({
      label: '1 JANUARY, 2027',
      overdue: false,
      tone: 'secondary',
    })
  })

  it('marks older dates as overdue', () => {
    expect(dueInfo(at(1))).toEqual({ label: '1 AUGUST, 2026', overdue: true, tone: 'primary' })
  })

  it('compares against an explicit reference time instead of the clock', () => {
    const now = new Date(2026, 7, 10, 9, 0)
    expect(dueInfo(at(9), now)).toEqual({ label: 'YESTERDAY', overdue: true, tone: 'primary' })
    expect(dueInfo(at(10), now).label).toBe('TODAY')
  })

  it('counts whole days across a daylight-saving change', () => {
    // Late March and late October cross a DST switch in many timezones; the
    // day count must stay exact either way.
    const now = new Date(2026, 2, 27, 12, 0)
    expect(dueInfo(new Date(2026, 2, 30, 12, 0).toISOString(), now).tone).toBe('secondary')
    expect(dueInfo(new Date(2026, 2, 29, 12, 0).toISOString(), now).tone).toBe('tertiary')
    const autumn = new Date(2026, 9, 26, 12, 0)
    expect(dueInfo(new Date(2026, 9, 25, 12, 0).toISOString(), autumn).label).toBe('YESTERDAY')
  })

  it('falls back for malformed timestamps', () => {
    expect(dueInfo('not a date').label).toBe('NO DUE DATE')
  })
})

describe('taskDueInfo', () => {
  const now = new Date(2026, 7, 6, 9, 0)
  const yesterday = new Date(2026, 7, 5, 15, 0).toISOString()
  const today = new Date(2026, 7, 6, 15, 0).toISOString()

  it('flags open tasks like dueInfo does', () => {
    expect(taskDueInfo(task({ dueDate: yesterday, status: 'IN_PROGRESS' }), now)).toEqual(
      dueInfo(yesterday, now),
    )
  })

  it.each(['DONE', 'CANCELLED'] as const)('never flags a %s task, keeping its label', (status) => {
    expect(taskDueInfo(task({ dueDate: yesterday, status }), now)).toEqual({
      label: 'YESTERDAY',
      overdue: false,
      tone: 'secondary',
    })
    expect(taskDueInfo(task({ dueDate: today, status }), now).tone).toBe('secondary')
  })
})

describe('dueHint', () => {
  it('names overdue and soon-due dates and stays silent otherwise', () => {
    expect(dueHint({ label: 'YESTERDAY', overdue: true, tone: 'primary' })).toBe('overdue')
    expect(dueHint({ label: 'TODAY', overdue: false, tone: 'tertiary' })).toBe('due soon')
    expect(dueHint({ label: '9 AUGUST, 2026', overdue: false, tone: 'secondary' })).toBeNull()
  })
})
