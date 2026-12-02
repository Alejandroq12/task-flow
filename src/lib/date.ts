/**
 * Calendar-day helpers. A "day" is a local date with no time of day, carried
 * around as a YYYY-MM-DD string; Date objects built here sit at local noon or
 * midnight and are only ever read back through their local getters.
 */

/** Formats `date` as its local YYYY-MM-DD calendar day. */
export const toIsoDay = (date: Date) =>
  `${String(date.getFullYear())}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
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

/** The day `days` after `date` (negative goes back), at local midnight. */
export const addDays = (date: Date, days: number) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)

/** Same day `months` away, clamped to the end of shorter months (Jan 31 -> Feb 28). */
export function addMonths(date: Date, months: number): Date {
  const first = new Date(date.getFullYear(), date.getMonth() + months, 1)
  const lastDay = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  return new Date(first.getFullYear(), first.getMonth(), Math.min(date.getDate(), lastDay))
}

/** Spoken name for a day, e.g. "Tuesday, December 1, 2026". */
export const formatDayLabel = (date: Date) =>
  date.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
