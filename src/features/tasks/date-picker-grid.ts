import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react'
import {
  addDays,
  addMonths,
  clampDay,
  isDayInRange,
  monthOverlapsRange,
  parseIsoDay,
  toIsoDay,
  type DayRange,
} from '@/lib/date'

/**
 * The month on show, starting on the selectable day nearest to `value`, or to
 * today when there is none. A value outside `range` is pulled inside it, since
 * paging only reaches months with a selectable day and could never leave a
 * month outside the range. `canMoveView` says whether paging by `deltaMonths`
 * reaches such a month; `moveView` ignores pages that don't.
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

  const canMoveView = (deltaMonths: number) => {
    const target = new Date(viewYear, viewMonth + deltaMonths, 1)
    return monthOverlapsRange(target.getFullYear(), target.getMonth(), range)
  }

  const moveView = (deltaMonths: number) => {
    if (canMoveView(deltaMonths)) showMonthOf(new Date(viewYear, viewMonth + deltaMonths, 1))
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

/**
 * Keyboard support for a grid of day buttons tagged with `data-iso`: arrows move
 * by day/week, Home/End to the week's edges, PageUp/PageDown by month (with
 * Shift, by year), never past the ends of `range`. Leaving the visible month
 * pages the view, then focuses the target day once it has rendered.
 *
 * Spread `gridRef`, `onKeyDown` and `onFocus` on the element wrapping the days
 * and give each day `tabIndex={tabIndexFor(iso)}`. `preferredStops` lists the
 * days (e.g. selected, today) to use as the tab stop when not yet focused.
 */
export function useDayGrid(
  viewYear: number,
  viewMonth: number,
  showMonthOf: (date: Date) => void,
  preferredStops: string[],
  range: DayRange,
) {
  const gridRef = useRef<HTMLDivElement>(null)
  const pendingFocus = useRef<string | null>(null)
  const [focusedIso, setFocusedIso] = useState<string | null>(null)

  // Roving tab stop: only one selectable day of the visible month is in the
  // Tab order, preferring the last focused day, then the caller's picks, then
  // the first selectable day.
  const monthPrefix = toIsoDay(new Date(viewYear, viewMonth, 1)).slice(0, 8)
  const tabStop =
    [focusedIso, ...preferredStops].find(
      (iso) => iso?.startsWith(monthPrefix) === true && isDayInRange(iso, range),
    ) ?? clampDay(`${monthPrefix}01`, range)

  useEffect(() => {
    const iso = pendingFocus.current
    if (iso === null) return
    pendingFocus.current = null
    gridRef.current?.querySelector<HTMLElement>(`[data-iso="${iso}"]`)?.focus()
  })

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!(event.target instanceof HTMLElement)) return
    const from = parseIsoDay(event.target.dataset.iso ?? '')
    if (from === null) return
    const reached = dateForKey(from, event)
    if (reached === null) return
    event.preventDefault()
    const iso = clampDay(toIsoDay(reached), range)
    const to = parseIsoDay(iso)
    if (to === null) return
    if (to.getFullYear() === viewYear && to.getMonth() === viewMonth) {
      gridRef.current?.querySelector<HTMLElement>(`[data-iso="${iso}"]`)?.focus()
      return
    }
    pendingFocus.current = iso
    showMonthOf(to)
  }

  const onFocus = (event: FocusEvent<HTMLDivElement>) => {
    if (event.target instanceof HTMLElement && event.target.dataset.iso !== undefined) {
      setFocusedIso(event.target.dataset.iso)
    }
  }

  const tabIndexFor = (iso: string) => (iso === tabStop ? 0 : -1)

  return { gridRef, onKeyDown, onFocus, tabIndexFor }
}
