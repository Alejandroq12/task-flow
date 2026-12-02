import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react'
import {
  addDays,
  addMonths,
  clampDay,
  isDayInRange,
  localDay,
  parseIsoDay,
  toIsoDay,
  type DayRange,
} from '@/lib/date'

/**
 * The month on show, starting on the selectable day nearest to `value`, or to
 * today when there is none. A value outside `range` is pulled inside it, so
 * the view always holds a selectable day. Paging by `deltaMonths` stops at the
 * nearest month that still has one (a year arrow lands on the last allowed
 * month rather than doing nothing); `canMoveView` says whether a page would
 * change the month at all.
 */
export function useMonthView(value: string, range: DayRange) {
  const today = new Date()
  const start = parseIsoDay(value) === null ? toIsoDay(today) : value
  const initial = parseIsoDay(clampDay(start, range)) ?? today
  const [viewYear, setViewYear] = useState(initial.getFullYear())
  const [viewMonth, setViewMonth] = useState(initial.getMonth())

  const showMonthOf = (date: Date) => {
    setViewYear(date.getFullYear())
    setViewMonth(date.getMonth())
  }

  // Clamping the first of the target month into the range yields a day in the
  // nearest month that has a selectable day.
  const pageTarget = (deltaMonths: number) =>
    parseIsoDay(clampDay(toIsoDay(localDay(viewYear, viewMonth + deltaMonths, 1)), range))

  const canMoveView = (deltaMonths: number) => {
    const target = pageTarget(deltaMonths)
    return target !== null && (target.getFullYear() !== viewYear || target.getMonth() !== viewMonth)
  }

  const moveView = (deltaMonths: number) => {
    const target = pageTarget(deltaMonths)
    if (target !== null) showMonthOf(target)
  }

  return { today, initial, viewYear, viewMonth, moveView, canMoveView, showMonthOf }
}

/**
 * Day reached from `date` with a calendar navigation key, or null for other
 * keys. Chords with Alt, Ctrl or Meta are left alone so browser and screen
 * reader shortcuts such as Alt+ArrowLeft (history back) keep working.
 */
export function dateForKey(
  date: Date,
  event: Pick<KeyboardEvent, 'key' | 'shiftKey' | 'altKey' | 'ctrlKey' | 'metaKey'>,
): Date | null {
  if (event.altKey || event.ctrlKey || event.metaKey) return null
  switch (event.key) {
    case 'ArrowLeft':
      return addDays(date, -1)
    case 'ArrowRight':
      return addDays(date, 1)
    case 'ArrowUp':
      return addDays(date, -7)
    case 'ArrowDown':
      return addDays(date, 7)
    case 'Home':
      return addDays(date, -date.getDay())
    case 'End':
      return addDays(date, 6 - date.getDay())
    case 'PageUp':
      return addMonths(date, event.shiftKey ? -12 : -1)
    case 'PageDown':
      return addMonths(date, event.shiftKey ? 12 : 1)
    default:
      return null
  }
}

interface DayGridOptions {
  /** The month on show, as kept by `useMonthView`. */
  viewYear: number
  viewMonth: number
  /** Pages the view to the month of a day the keyboard moved to. */
  showMonthOf: (date: Date) => void
  /** The chosen (or staged) YYYY-MM-DD day, or '' for none. */
  selected: string
  /** Today's YYYY-MM-DD day. */
  today: string
  range: DayRange
}

/**
 * Keyboard support for a grid of day buttons tagged with `data-iso`: arrows move
 * by day/week, Home/End to the week's edges, PageUp/PageDown by month (with
 * Shift, by year), never past the ends of `range`. Leaving the visible month
 * pages the view, then focuses the target day once it has rendered.
 *
 * Spread `gridRef`, `onKeyDown` and `onFocus` on the element wrapping the days
 * and give each day `tabIndex={tabIndexFor(iso)}`. `focusDay` moves focus to
 * any day the same way, paging the view first when needed.
 */
export function useDayGrid({
  viewYear,
  viewMonth,
  showMonthOf,
  selected,
  today,
  range,
}: DayGridOptions) {
  const gridRef = useRef<HTMLDivElement>(null)
  const pendingFocus = useRef<string | null>(null)
  // The day focused last, with the selection it was focused under: once the
  // selection changes (e.g. a quick pick), the newly selected day takes over
  // as the tab stop instead of a day the user has merely moved past.
  const [lastFocus, setLastFocus] = useState<{ iso: string; selected: string } | null>(null)
  const focusedIso = lastFocus?.selected === selected ? lastFocus.iso : null

  // Roving tab stop: only one selectable day of the visible month is in the
  // Tab order, preferring the last focused day, then the selected day, then
  // today, then the first selectable day.
  const monthPrefix = toIsoDay(localDay(viewYear, viewMonth, 1)).slice(0, 8)
  const tabStop =
    [focusedIso, selected, today].find(
      (iso) => iso?.startsWith(monthPrefix) === true && isDayInRange(iso, range),
    ) ?? clampDay(`${monthPrefix}01`, range)

  useEffect(() => {
    const iso = pendingFocus.current
    if (iso === null) return
    pendingFocus.current = null
    gridRef.current?.querySelector<HTMLElement>(`[data-iso="${iso}"]`)?.focus()
  })

  // Focuses the day `iso`, first paging the view to its month when it is not
  // the one on show (the focus then lands once that month has rendered).
  const focusDay = (iso: string) => {
    const to = parseIsoDay(iso)
    if (to === null) return
    if (to.getFullYear() === viewYear && to.getMonth() === viewMonth) {
      gridRef.current?.querySelector<HTMLElement>(`[data-iso="${iso}"]`)?.focus()
      return
    }
    pendingFocus.current = iso
    showMonthOf(to)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!(event.target instanceof HTMLElement)) return
    const from = parseIsoDay(event.target.dataset.iso ?? '')
    if (from === null) return
    const reached = dateForKey(from, event)
    if (reached === null) return
    event.preventDefault()
    focusDay(clampDay(toIsoDay(reached), range))
  }

  const onFocus = (event: FocusEvent<HTMLDivElement>) => {
    if (event.target instanceof HTMLElement && event.target.dataset.iso !== undefined) {
      setLastFocus({ iso: event.target.dataset.iso, selected })
    }
  }

  const tabIndexFor = (iso: string) => (iso === tabStop ? 0 : -1)

  return { gridRef, onKeyDown, onFocus, tabIndexFor, focusDay }
}
