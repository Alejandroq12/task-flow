import { describe, expect, it } from 'vitest'
import { dueChipLabel, ownerChipLabel, tagsChipLabel } from '@/features/tasks/filter-labels'

describe('dueChipLabel', () => {
  it('abbreviates long month names with a dot', () => {
    expect(dueChipLabel('2026-08-06')).toBe('Aug. 6 2026')
    expect(dueChipLabel('2026-01-15')).toBe('Jan. 15 2026')
  })

  it('leaves months that are already short without a dot', () => {
    expect(dueChipLabel('2026-05-01')).toBe('May 1 2026')
  })

  it('does not pad the day', () => {
    expect(dueChipLabel('2026-12-09')).toBe('Dec. 9 2026')
  })

  it('keeps the calendar day at the edges of the year', () => {
    expect(dueChipLabel('2026-12-31')).toBe('Dec. 31 2026')
    expect(dueChipLabel('2027-01-01')).toBe('Jan. 1 2027')
  })
})

describe('ownerChipLabel', () => {
  const users = [
    { id: 'user-1', fullName: 'Jane Doe' },
    { id: 'user-2', fullName: 'Sam Lee' },
  ]

  it('names the filter when no owner is picked', () => {
    expect(ownerChipLabel(null, undefined, false)).toBe('Owner')
    expect(ownerChipLabel(null, users, false)).toBe('Owner')
  })

  it('shows the picked user name', () => {
    expect(ownerChipLabel('user-2', users, false)).toBe('Sam Lee')
  })

  it('keeps the name from earlier data when a refetch fails', () => {
    expect(ownerChipLabel('user-1', users, true)).toBe('Jane Doe')
  })

  it('reads as loading until users arrive', () => {
    expect(ownerChipLabel('user-1', undefined, false)).toBe('Loading…')
  })

  it('flags an id that matches no user', () => {
    expect(ownerChipLabel('ghost', users, false)).toBe('Unknown owner')
  })

  it('flags the owner as unknown when users fail to load', () => {
    expect(ownerChipLabel('user-1', undefined, true)).toBe('Unknown owner')
  })
})

describe('tagsChipLabel', () => {
  it('names the filter when no tag is picked', () => {
    expect(tagsChipLabel([])).toBe('Tags')
  })

  it('spells out one or two tags with their display labels', () => {
    expect(tagsChipLabel(['NODE_JS'])).toBe('NODE JS')
    expect(tagsChipLabel(['IOS', 'REACT'])).toBe('IOS, REACT')
  })

  it('switches to a count beyond two tags', () => {
    expect(tagsChipLabel(['IOS', 'ANDROID', 'REACT'])).toBe('3 tags')
    expect(tagsChipLabel(['IOS', 'ANDROID', 'REACT', 'NODE_JS', 'RAILS'])).toBe('5 tags')
  })
})
