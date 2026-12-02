import { describe, expect, it } from 'vitest'
import { dateForKey } from '@/features/tasks/date-picker-grid'
import { toIsoDay } from '@/lib/date'

const press = (
  key: string,
  modifiers: { shift?: boolean; alt?: boolean; ctrl?: boolean; meta?: boolean } = {},
) => ({
  key,
  shiftKey: modifiers.shift ?? false,
  altKey: modifiers.alt ?? false,
  ctrlKey: modifiers.ctrl ?? false,
  metaKey: modifiers.meta ?? false,
})

// Wednesday, August 12, 2026.
const from = new Date(2026, 7, 12)
const reached = (...args: Parameters<typeof press>) => {
  const date = dateForKey(from, press(...args))
  return date === null ? null : toIsoDay(date)
}

describe('dateForKey', () => {
  it.each([
    ['ArrowLeft', '2026-08-11'],
    ['ArrowRight', '2026-08-13'],
    ['ArrowUp', '2026-08-05'],
    ['ArrowDown', '2026-08-19'],
    ['Home', '2026-08-09'],
    ['End', '2026-08-15'],
    ['PageUp', '2026-07-12'],
    ['PageDown', '2026-09-12'],
  ])('moves %s to %s', (key, expected) => {
    expect(reached(key)).toBe(expected)
  })

  it('pages by year with Shift', () => {
    expect(reached('PageUp', { shift: true })).toBe('2025-08-12')
    expect(reached('PageDown', { shift: true })).toBe('2027-08-12')
  })

  it('keeps Home and End on a day already at the week edge', () => {
    expect(toIsoDay(dateForKey(new Date(2026, 7, 9), press('Home')) ?? from)).toBe('2026-08-09')
    expect(toIsoDay(dateForKey(new Date(2026, 7, 15), press('End')) ?? from)).toBe('2026-08-15')
  })

  it('ignores keys that do not navigate', () => {
    expect(reached('Enter')).toBeNull()
    expect(reached('a')).toBeNull()
  })

  it('ignores chords with Alt, Ctrl or Meta', () => {
    expect(reached('ArrowLeft', { alt: true })).toBeNull()
    expect(reached('Home', { ctrl: true })).toBeNull()
    expect(reached('ArrowRight', { meta: true })).toBeNull()
  })

  it('crosses year boundaries', () => {
    expect(toIsoDay(dateForKey(new Date(2026, 0, 1), press('ArrowLeft')) ?? from)).toBe(
      '2025-12-31',
    )
    expect(toIsoDay(dateForKey(new Date(2026, 11, 31), press('PageDown')) ?? from)).toBe(
      '2027-01-31',
    )
  })
})
