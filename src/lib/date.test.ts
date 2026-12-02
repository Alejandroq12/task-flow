import { describe, expect, it } from 'vitest'
import {
  addDays,
  addMonths,
  calendarWeeks,
  clampDay,
  formatDayLabel,
  formatDueDay,
  formatMonthYear,
  formatShortDay,
  isDayInRange,
  localDay,
  parseIsoDay,
  toIsoDay,
} from '@/lib/date'

describe('toIsoDay', () => {
  it('formats the local calendar day with zero padding', () => {
    expect(toIsoDay(new Date(2026, 0, 5))).toBe('2026-01-05')
    expect(toIsoDay(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31')
  })

  it('pads years before 1000 to four digits', () => {
    const date = new Date(2026, 0, 5)
    date.setFullYear(987)
    expect(toIsoDay(date)).toBe('0987-01-05')
    expect(parseIsoDay('0987-01-05')?.getFullYear()).toBe(987)
  })
})

describe('parseIsoDay', () => {
  it('parses a day at local noon', () => {
    const date = parseIsoDay('2026-08-06')
    expect(date?.getFullYear()).toBe(2026)
    expect(date?.getMonth()).toBe(7)
    expect(date?.getDate()).toBe(6)
    expect(date?.getHours()).toBe(12)
  })

  it('round-trips with toIsoDay', () => {
    const date = parseIsoDay('2024-02-29')
    expect(date).not.toBeNull()
    if (date !== null) expect(toIsoDay(date)).toBe('2024-02-29')
  })

  it.each(['', 'not-a-date', '2026-8-6', '2026-08-06T00:00:00Z', ' 2026-08-06'])(
    'rejects the malformed value %j',
    (value) => {
      expect(parseIsoDay(value)).toBeNull()
    },
  )

  it.each(['2026-13-01', '2026-00-10', '2026-02-29', '2026-02-31', '2026-04-31', '2026-08-00'])(
    'rejects the impossible day %s',
    (value) => {
      expect(parseIsoDay(value)).toBeNull()
    },
  )
})

/** Parses a YYYY-MM-DD fixture, failing the test if it is not a real day. */
const isoDate = (iso: string) => {
  const date = parseIsoDay(iso)
  if (date === null) throw new Error(`Not a calendar day: ${iso}`)
  return date
}

describe('localDay', () => {
  it('builds the day at local midnight, rolling over like the Date constructor', () => {
    expect(toIsoDay(localDay(2026, 7, 6))).toBe('2026-08-06')
    expect(localDay(2026, 7, 6).getHours()).toBe(0)
    expect(toIsoDay(localDay(2026, 0, 32))).toBe('2026-02-01')
    expect(toIsoDay(localDay(2026, 0, 0))).toBe('2025-12-31')
    expect(toIsoDay(localDay(2026, 12, 1))).toBe('2027-01-01')
  })

  it('keeps years 0-99 instead of mapping them to the 1900s', () => {
    expect(toIsoDay(localDay(50, 0, 1))).toBe('0050-01-01')
    expect(toIsoDay(localDay(0, 5, 15))).toBe('0000-06-15')
  })
})

describe('addDays', () => {
  it('moves forwards and backwards across month and year edges', () => {
    expect(toIsoDay(addDays(new Date(2026, 0, 31), 1))).toBe('2026-02-01')
    expect(toIsoDay(addDays(new Date(2026, 0, 1), -1))).toBe('2025-12-31')
    expect(toIsoDay(addDays(new Date(2026, 7, 6), 7))).toBe('2026-08-13')
  })

  it('stays in the first century instead of jumping to the 1900s', () => {
    expect(toIsoDay(addDays(isoDate('0050-12-31'), 1))).toBe('0051-01-01')
  })

  it('returns a new date and leaves the input alone', () => {
    const start = new Date(2026, 7, 6)
    const result = addDays(start, 0)
    expect(result).not.toBe(start)
    expect(toIsoDay(start)).toBe('2026-08-06')
  })
})

describe('addMonths', () => {
  it('keeps the day of the month when it exists', () => {
    expect(toIsoDay(addMonths(new Date(2026, 7, 10), 1))).toBe('2026-09-10')
    expect(toIsoDay(addMonths(new Date(2026, 7, 10), -12))).toBe('2025-08-10')
  })

  it('clamps to the last day of shorter months', () => {
    expect(toIsoDay(addMonths(new Date(2026, 0, 31), 1))).toBe('2026-02-28')
    expect(toIsoDay(addMonths(new Date(2024, 0, 31), 1))).toBe('2024-02-29')
    expect(toIsoDay(addMonths(new Date(2026, 2, 31), -1))).toBe('2026-02-28')
    expect(toIsoDay(addMonths(new Date(2024, 1, 29), 12))).toBe('2025-02-28')
  })

  it('crosses year boundaries', () => {
    expect(toIsoDay(addMonths(new Date(2026, 11, 15), 1))).toBe('2027-01-15')
    expect(toIsoDay(addMonths(new Date(2026, 0, 15), -1))).toBe('2025-12-15')
  })

  it('stays in the first century', () => {
    expect(toIsoDay(addMonths(isoDate('0050-01-31'), 1))).toBe('0050-02-28')
  })
})

describe('formatDayLabel', () => {
  it('spells out the weekday, month, day and year', () => {
    expect(formatDayLabel(new Date(2026, 11, 1))).toBe('Tuesday, December 1, 2026')
  })
})

describe('formatMonthYear', () => {
  it('names the month in short or long form with its year', () => {
    expect(formatMonthYear(new Date(2026, 11, 1), 'short')).toBe('Dec 2026')
    expect(formatMonthYear(new Date(2026, 11, 1), 'long')).toBe('December 2026')
  })
})

describe('formatShortDay', () => {
  it('abbreviates the weekday and month and leaves out the year', () => {
    expect(formatShortDay(new Date(2026, 11, 1))).toBe('Tue, Dec 1')
  })
})

describe('formatDueDay', () => {
  it('abbreviates the month with a period', () => {
    expect(formatDueDay(new Date(2026, 7, 6))).toBe('Aug. 6 2026')
    expect(formatDueDay(new Date(2026, 8, 30))).toBe('Sep. 30 2026')
  })

  it('leaves months that are already short without a period', () => {
    expect(formatDueDay(new Date(2026, 4, 5))).toBe('May 5 2026')
  })
})

describe('calendarWeeks', () => {
  const isoWeeks = (weeks: Date[][]) => weeks.map((week) => week.map(toIsoDay))

  it('returns Sunday-first weeks that spill into the neighbouring months', () => {
    // August 2026 starts on a Saturday and ends on a Monday: six weeks.
    const weeks = isoWeeks(calendarWeeks(2026, 7))
    expect(weeks).toHaveLength(6)
    expect(weeks[0]).toEqual([
      '2026-07-26',
      '2026-07-27',
      '2026-07-28',
      '2026-07-29',
      '2026-07-30',
      '2026-07-31',
      '2026-08-01',
    ])
    expect(weeks[5]?.[0]).toBe('2026-08-30')
    expect(weeks[5]?.[6]).toBe('2026-09-05')
  })

  it('returns only the weeks the month touches', () => {
    // February 2026 starts on a Sunday and has 28 days: exactly four weeks.
    const weeks = isoWeeks(calendarWeeks(2026, 1))
    expect(weeks).toHaveLength(4)
    expect(weeks[0]?.[0]).toBe('2026-02-01')
    expect(weeks[3]?.[6]).toBe('2026-02-28')
  })

  it('lays out months of the first century', () => {
    const days = isoWeeks(calendarWeeks(50, 0)).flat()
    expect(days).toContain('0050-01-01')
    expect(days).toContain('0050-01-31')
    expect(days.every((iso) => iso.startsWith('0049-') || iso.startsWith('0050-'))).toBe(true)
  })

  it('pads to a fixed number of weeks when asked', () => {
    const weeks = isoWeeks(calendarWeeks(2026, 1, 6))
    expect(weeks).toHaveLength(6)
    expect(weeks[5]?.[6]).toBe('2026-03-14')
  })
})

describe('isDayInRange', () => {
  const range = { min: '2026-08-06', max: '2026-08-20' }

  it('includes both ends', () => {
    expect(isDayInRange('2026-08-06', range)).toBe(true)
    expect(isDayInRange('2026-08-20', range)).toBe(true)
  })

  it('excludes days outside the range', () => {
    expect(isDayInRange('2026-08-05', range)).toBe(false)
    expect(isDayInRange('2026-08-21', range)).toBe(false)
  })

  it('treats a missing end as open', () => {
    expect(isDayInRange('1999-01-01', { max: '2026-08-20' })).toBe(true)
    expect(isDayInRange('2999-01-01', { min: '2026-08-06' })).toBe(true)
    expect(isDayInRange('2026-08-06', {})).toBe(true)
  })
})

describe('clampDay', () => {
  const range = { min: '2026-08-06', max: '2026-08-20' }

  it('pulls days outside the range to the nearest end', () => {
    expect(clampDay('2026-07-31', range)).toBe('2026-08-06')
    expect(clampDay('2026-09-01', range)).toBe('2026-08-20')
  })

  it('keeps days inside the range', () => {
    expect(clampDay('2026-08-10', range)).toBe('2026-08-10')
    expect(clampDay('1999-01-01', {})).toBe('1999-01-01')
  })
})
