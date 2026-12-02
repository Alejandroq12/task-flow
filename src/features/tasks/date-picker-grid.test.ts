import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { dateForKey, useMonthView } from '@/features/tasks/date-picker-grid'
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

describe('useMonthView', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-08-06T12:00:00'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  const shown = (view: { viewYear: number; viewMonth: number }) =>
    `${String(view.viewYear)}-${String(view.viewMonth + 1).padStart(2, '0')}`

  it('starts on the month of the value', () => {
    const { result } = renderHook(() => useMonthView('2026-03-15', {}))
    expect(shown(result.current)).toBe('2026-03')
    expect(toIsoDay(result.current.initial)).toBe('2026-03-15')
  })

  it.each(['', 'not-a-date', '2026-02-31'])('starts on today for the value %j', (value) => {
    const { result } = renderHook(() => useMonthView(value, {}))
    expect(shown(result.current)).toBe('2026-08')
    expect(toIsoDay(result.current.initial)).toBe('2026-08-06')
  })

  it('pulls a value outside the range to its nearest end', () => {
    const { result } = renderHook(() => useMonthView('2026-12-24', { max: '2026-10-31' }))
    expect(shown(result.current)).toBe('2026-10')
    expect(toIsoDay(result.current.initial)).toBe('2026-10-31')
  })

  it('pages by months and years, stopping on the last allowed month', () => {
    const { result } = renderHook(() =>
      useMonthView('', { min: '2026-08-06', max: '2027-03-01' }),
    )
    expect(result.current.canMoveView(-1)).toBe(false)

    act(() => {
      result.current.moveView(1)
    })
    expect(shown(result.current)).toBe('2026-09')

    act(() => {
      result.current.moveView(12)
    })
    expect(shown(result.current)).toBe('2027-03')
    expect(result.current.canMoveView(1)).toBe(false)
    expect(result.current.canMoveView(12)).toBe(false)
    expect(result.current.canMoveView(-12)).toBe(true)
  })

  it('cannot page at all when the range fits in one month', () => {
    const { result } = renderHook(() =>
      useMonthView('', { min: '2026-08-03', max: '2026-08-20' }),
    )
    for (const delta of [-12, -1, 1, 12]) expect(result.current.canMoveView(delta)).toBe(false)
  })

  it('shows the month of a given day', () => {
    const { result } = renderHook(() => useMonthView('', {}))
    act(() => {
      result.current.showMonthOf(new Date(2030, 0, 15))
    })
    expect(shown(result.current)).toBe('2030-01')
  })
})
