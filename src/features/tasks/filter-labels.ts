/**
 * Due-date chip label for a YYYY-MM-DD day, e.g. "Aug. 6 2026". Only months
 * that are actually shortened get a dot, so May reads "May 1 2026".
 */
export function dueChipLabel(day: string): string {
  // Midday keeps the calendar day intact in every time zone.
  const date = new Date(`${day}T12:00:00`)
  const short = date.toLocaleDateString('en-US', { month: 'short' })
  const long = date.toLocaleDateString('en-US', { month: 'long' })
  const month = short === long ? short : `${short}.`
  return `${month} ${String(date.getDate())} ${String(date.getFullYear())}`
}
