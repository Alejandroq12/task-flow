/**
 * Calendar-day helpers. A "day" is a local date with no time of day, carried
 * around as a YYYY-MM-DD string; Date objects built here sit at local noon or
 * midnight and are only ever read back through their local getters.
 */

/**
 * Formats `date` as its local YYYY-MM-DD calendar day. The year is padded to
 * four digits so years before 1000 still round-trip through `parseIsoDay`.
 */
export const toIsoDay = (date: Date) =>
  `${String(date.getFullYear()).padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`

/**
 * Parses a YYYY-MM-DD string as local noon, so the calendar day never shifts
 * with the time zone. Returns null for empty or malformed values, including
 * days a month does not have: engines roll "2026-02-31" over to March 3, so
 * the parsed date must format back to the same string.
 */
export const parseIsoDay = (iso: string): Date | null => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null
  const date = new Date(`${iso}T12:00:00`)
  return toIsoDay(date) === iso ? date : null
}

/**
 * Local midnight of `day` in `month` (0-based) of `year`. Out-of-range months
 * and days roll over as with `new Date(year, month, day)`, but unlike that
 * constructor, years 0-99 are not read as 1900-1999.
 */
export function localDay(year: number, month: number, day: number): Date {
  const date = new Date(2000, 0, 1)
  date.setFullYear(year, month, day)
  return date
}

/** The day `days` after `date` (negative goes back), at local midnight. */
export const addDays = (date: Date, days: number) =>
  localDay(date.getFullYear(), date.getMonth(), date.getDate() + days)

/** Same day `months` away, clamped to the end of shorter months (Jan 31 -> Feb 28). */
export function addMonths(date: Date, months: number): Date {
  const first = localDay(date.getFullYear(), date.getMonth() + months, 1)
  const lastDay = localDay(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  return localDay(first.getFullYear(), first.getMonth(), Math.min(date.getDate(), lastDay))
}

// Built once: a calendar labels 30-42 days per render, and toLocaleDateString
// would set up a fresh formatter for each of them.
const dayLabelFormat = new Intl.DateTimeFormat('en-US', {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
  year: 'numeric',
})

/** Spoken name for a day, e.g. "Tuesday, December 1, 2026". */
export const formatDayLabel = (date: Date) => dayLabelFormat.format(date)

const monthYearFormats = {
  short: new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric' }),
  long: new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }),
}

/**
 * Calendar heading for the month of `date`: "Dec 2026" in the `short` style,
 * "December 2026" in the `long` one.
 */
export const formatMonthYear = (date: Date, style: keyof typeof monthYearFormats) =>
  monthYearFormats[style].format(date)

const shortDayFormat = new Intl.DateTimeFormat('en-US', {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
})

/** Abbreviated day without its year, e.g. "Tue, Dec 1". */
export const formatShortDay = (date: Date) => shortDayFormat.format(date)

const shortMonthFormat = new Intl.DateTimeFormat('en-US', { month: 'short' })
const longMonthFormat = new Intl.DateTimeFormat('en-US', { month: 'long' })

/**
 * Compact day as due dates are shown, e.g. "Aug. 6 2026". Only months that are
 * actually shortened take a period, so May reads "May 5 2026".
 */
export function formatDueDay(date: Date): string {
  const short = shortMonthFormat.format(date)
  const month = short === longMonthFormat.format(date) ? short : `${short}.`
  return `${month} ${String(date.getDate())} ${String(date.getFullYear())}`
}

/**
 * The weeks (Sunday first) that show `month` of `year` (0-based) in a calendar,
 * each a run of seven days that may spill into the neighbouring months. Pass
 * `weekCount` for a fixed-height grid; by default only the weeks the month
 * touches are returned (four to six).
 */
export function calendarWeeks(year: number, month: number, weekCount?: number): Date[][] {
  const firstWeekday = localDay(year, month, 1).getDay()
  const daysInMonth = localDay(year, month + 1, 0).getDate()
  const count = weekCount ?? Math.ceil((firstWeekday + daysInMonth) / 7)
  return Array.from({ length: count }, (_, week) =>
    Array.from(
      { length: 7 },
      (_, weekday) => localDay(year, month, week * 7 + weekday + 1 - firstWeekday),
    ),
  )
}

/** Inclusive YYYY-MM-DD bounds; either end may be left open. */
export interface DayRange {
  min?: string
  max?: string
}

/** Whether the YYYY-MM-DD `iso` falls inside `range` (days compare as strings). */
export const isDayInRange = (iso: string, { min, max }: DayRange) =>
  (min === undefined || iso >= min) && (max === undefined || iso <= max)

/** The day in `range` nearest to the YYYY-MM-DD `iso`. */
export function clampDay(iso: string, { min, max }: DayRange): string {
  if (min !== undefined && iso < min) return min
  if (max !== undefined && iso > max) return max
  return iso
}
