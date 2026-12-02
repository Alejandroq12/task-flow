import { describe, expect, it } from 'vitest'
import { dueChipLabel } from '@/features/tasks/filter-labels'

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
