import {
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type FocusEvent,
  type KeyboardEvent,
} from 'react'
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
  ChevronThinRightIcon,
} from '@/features/tasks/icons'
import type { IconProps } from '@/components/ui/icons'

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
const DIALOG_WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

const toIso = (date: Date) =>
  `${String(date.getFullYear())}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`

/**
 * Parses a YYYY-MM-DD string as local noon, so the calendar day never shifts
 * with the time zone. Returns null for empty or malformed values.
 */
const fromIso = (iso: string): Date | null => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null
  const date = new Date(`${iso}T12:00:00`)
  return Number.isNaN(date.getTime()) ? null : date
}

/** Spoken name for a day button, e.g. "Tuesday, December 1, 2026". */
const dayLabel = (date: Date) =>
  date.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })

function useMonthView(value: string) {
  const today = new Date()
  const initial = fromIso(value) ?? today
  const [viewYear, setViewYear] = useState(initial.getFullYear())
  const [viewMonth, setViewMonth] = useState(initial.getMonth())

  const showMonthOf = (date: Date) => {
    setViewYear(date.getFullYear())
    setViewMonth(date.getMonth())
  }

  const moveView = (deltaMonths: number) => {
    showMonthOf(new Date(viewYear, viewMonth + deltaMonths, 1))
  }

  return { today, initial, viewYear, viewMonth, moveView, showMonthOf }
}

/** Same day `months` away, clamped to the end of shorter months (Jan 31 -> Feb 28). */
function addMonths(date: Date, months: number): Date {
  const first = new Date(date.getFullYear(), date.getMonth() + months, 1)
  const lastDay = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  return new Date(first.getFullYear(), first.getMonth(), Math.min(date.getDate(), lastDay))
}

/** Day reached from `date` with a calendar navigation key, or null for other keys. */
function dateForKey(date: Date, event: KeyboardEvent): Date | null {
  const addDays = (days: number) =>
    new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
  switch (event.key) {
    case 'ArrowLeft':
      return addDays(-1)
    case 'ArrowRight':
      return addDays(1)
    case 'ArrowUp':
      return addDays(-7)
    case 'ArrowDown':
      return addDays(7)
    case 'Home':
      return addDays(-date.getDay())
    case 'End':
      return addDays(6 - date.getDay())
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
 * Shift, by year). Leaving the visible month pages the view, then focuses the
 * target day once it has rendered.
 *
 * Spread `gridRef`, `onKeyDown` and `onFocus` on the element wrapping the days
 * and give each day `tabIndex={tabIndexFor(iso)}`. `preferredStops` lists the
 * days (e.g. selected, today) to use as the tab stop when not yet focused.
 */
function useDayGrid(
  viewYear: number,
  viewMonth: number,
  showMonthOf: (date: Date) => void,
  preferredStops: string[],
) {
  const gridRef = useRef<HTMLDivElement>(null)
  const pendingFocus = useRef<string | null>(null)
  const [focusedIso, setFocusedIso] = useState<string | null>(null)

  // Roving tab stop: only one day of the visible month is in the Tab order,
  // preferring the last focused day, then the caller's picks, then the 1st.
  const monthPrefix = toIso(new Date(viewYear, viewMonth, 1)).slice(0, 8)
  const tabStop =
    [focusedIso, ...preferredStops].find((iso) => iso?.startsWith(monthPrefix) === true) ??
    `${monthPrefix}01`

  useEffect(() => {
    const iso = pendingFocus.current
    if (iso === null) return
    pendingFocus.current = null
    gridRef.current?.querySelector<HTMLElement>(`[data-iso="${iso}"]`)?.focus()
  })

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!(event.target instanceof HTMLElement)) return
    const from = fromIso(event.target.dataset.iso ?? '')
    if (from === null) return
    const to = dateForKey(from, event)
    if (to === null) return
    event.preventDefault()
    const iso = toIso(to)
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

const dayTone = (selected: boolean, isToday: boolean, inMonth: boolean) => {
  if (selected) return 'bg-primary-4 text-neutral-1'
  if (isToday) return 'border border-primary-4 text-neutral-1'
  return inMonth ? 'text-neutral-1' : 'text-neutral-2'
}

interface DatePickerProps {
  value: string
  onSelect: (iso: string) => void
}

function NavButton({
  label,
  delta,
  Icon,
  onNav,
}: {
  label: string
  delta: number
  Icon: ComponentType<IconProps>
  onNav: (delta: number) => void
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={() => {
        onNav(delta)
      }}
      className="flex size-4 items-center justify-center text-neutral-1"
    >
      <Icon className="size-4" />
    </button>
  )
}

/**
 * Compact desktop calendar. Clicking a day (or Today) reports it right away
 * through `onSelect`; `value` is a YYYY-MM-DD string or '' for none.
 */
export function DatePicker({ value, onSelect }: DatePickerProps) {
  const { today, viewYear, viewMonth, moveView, showMonthOf } = useMonthView(value)
  const todayIso = toIso(today)
  const { gridRef, onKeyDown, onFocus, tabIndexFor } = useDayGrid(
    viewYear,
    viewMonth,
    showMonthOf,
    [value, todayIso],
  )

  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
  })
  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay()
  const cells = Array.from({ length: 42 }, (_, index) => {
    return new Date(viewYear, viewMonth, index + 1 - firstWeekday)
  })

  return (
    <div
      role="dialog"
      aria-label="Choose due date"
      className="flex w-70 flex-col rounded border border-neutral-2 bg-neutral-5 shadow-depth-4"
    >
      <div className="flex w-full items-center justify-between px-2 py-2.25">
        <div className="flex items-center gap-1">
          <NavButton label="Previous year" delta={-12} Icon={ChevronsLeftIcon} onNav={moveView} />
          <NavButton label="Previous month" delta={-1} Icon={ChevronLeftIcon} onNav={moveView} />
        </div>
        <span aria-live="polite" className="text-picker font-semibold text-neutral-1">
          {monthLabel}
        </span>
        <div className="flex items-center gap-1">
          <NavButton label="Next month" delta={1} Icon={ChevronRightIcon} onNav={moveView} />
          <NavButton label="Next year" delta={12} Icon={ChevronsRightIcon} onNav={moveView} />
        </div>
      </div>
      <div className="h-px w-full bg-neutral-2" />
      <div
        ref={gridRef}
        onKeyDown={onKeyDown}
        onFocus={onFocus}
        className="flex w-full flex-col px-3 py-2"
      >
        <div aria-hidden="true" className="flex w-full">
          {WEEKDAYS.map((weekday) => (
            <div key={weekday} className="flex flex-1 justify-center px-1.5 py-0.75">
              <span className="w-6 text-center text-picker text-neutral-1">{weekday}</span>
            </div>
          ))}
        </div>
        {Array.from({ length: 6 }, (_, row) => (
          <div key={row} className="flex w-full">
            {cells.slice(row * 7, row * 7 + 7).map((day) => {
              const iso = toIso(day)
              return (
                <div key={iso} className="flex flex-1 justify-center px-1.5 py-0.75">
                  <button
                    type="button"
                    aria-label={dayLabel(day)}
                    data-iso={iso}
                    tabIndex={tabIndexFor(iso)}
                    aria-current={iso === todayIso ? 'date' : undefined}
                    aria-pressed={iso === value}
                    onClick={() => {
                      onSelect(iso)
                    }}
                    className={`w-6 rounded-xs py-px text-center text-picker ${dayTone(
                      iso === value,
                      iso === todayIso,
                      day.getMonth() === viewMonth,
                    )}`}
                  >
                    {day.getDate()}
                  </button>
                </div>
              )
            })}
          </div>
        ))}
      </div>
      <div className="h-px w-full bg-neutral-2" />
      <div className="flex w-full justify-center py-2.25">
        <button
          type="button"
          onClick={() => {
            // Bring today into view for callers that keep the picker open.
            showMonthOf(today)
            onSelect(todayIso)
          }}
          className="text-picker text-primary-4"
        >
          Today
        </button>
      </div>
    </div>
  )
}

const dialogDayTone = (selected: boolean, isToday: boolean) => {
  if (selected) return 'bg-primary-4'
  if (isToday) return 'border-2 border-primary-3'
  return ''
}

interface DatePickerDialogProps {
  value: string
  onCancel: () => void
  onConfirm: (iso: string) => void
}

/**
 * Full-width mobile calendar. Days only stage a choice; OK reports it through
 * `onConfirm` and Cancel discards it. Starts on `value`, or today when empty.
 */
export function DatePickerDialog({ value, onCancel, onConfirm }: DatePickerDialogProps) {
  const { today, initial, viewYear, viewMonth, moveView, showMonthOf } = useMonthView(value)
  const [pending, setPending] = useState(toIso(initial))
  const todayIso = toIso(today)
  const { gridRef, onKeyDown, onFocus, tabIndexFor } = useDayGrid(
    viewYear,
    viewMonth,
    showMonthOf,
    [pending, todayIso],
  )

  const pendingDate = fromIso(pending) ?? initial
  const headline = pendingDate.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })
  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  })
  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay()
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
  const rowCount = Math.ceil((firstWeekday + daysInMonth) / 7)

  return (
    <div role="dialog" aria-label="Choose due date" className="flex w-80 flex-col bg-neutral-5">
      <div className="flex w-full flex-col bg-primary-4 px-8 py-4">
        <span className="text-body-s leading-6 font-bold text-primary-1">
          {pendingDate.getFullYear()}
        </span>
        <span className="text-date-display font-bold text-neutral-1">{headline}</span>
      </div>
      <div
        ref={gridRef}
        onKeyDown={onKeyDown}
        onFocus={onFocus}
        className="flex w-full flex-col items-center border-x border-b border-neutral-2 px-5 py-6"
      >
        <div className="flex w-full items-center">
          <button
            type="button"
            aria-label="Previous month"
            onClick={() => {
              moveView(-1)
            }}
            className="flex size-10 items-center justify-center text-neutral-1"
          >
            <ChevronThinRightIcon className="size-6 rotate-180" />
          </button>
          <span
            aria-live="polite"
            className="flex-1 px-3 py-2 text-center text-body-s leading-6 font-bold text-neutral-2"
          >
            {monthLabel}
          </span>
          <button
            type="button"
            aria-label="Next month"
            onClick={() => {
              moveView(1)
            }}
            className="flex size-10 items-center justify-center text-neutral-1"
          >
            <ChevronThinRightIcon className="size-6" />
          </button>
        </div>
        <div aria-hidden="true" className="flex w-full">
          {DIALOG_WEEKDAYS.map((letter, index) => (
            <span
              key={`${letter}-${String(index)}`}
              className="flex h-10 flex-1 items-center justify-center text-body-s leading-6 font-bold text-neutral-2"
            >
              {letter}
            </span>
          ))}
        </div>
        {Array.from({ length: rowCount }, (_, row) => (
          <div key={row} className="flex w-full">
            {Array.from({ length: 7 }, (_, column) => {
              const dayNumber = row * 7 + column + 1 - firstWeekday
              if (dayNumber < 1 || dayNumber > daysInMonth) {
                return <span key={column} className="h-10 flex-1" />
              }
              const date = new Date(viewYear, viewMonth, dayNumber)
              const iso = toIso(date)
              return (
                <button
                  key={column}
                  type="button"
                  aria-label={dayLabel(date)}
                  data-iso={iso}
                  tabIndex={tabIndexFor(iso)}
                  aria-current={iso === todayIso ? 'date' : undefined}
                  aria-pressed={iso === pending}
                  onClick={() => {
                    setPending(iso)
                  }}
                  className={`flex h-10 flex-1 items-center justify-center rounded text-body-s leading-6 font-bold text-neutral-1 ${dialogDayTone(
                    iso === pending,
                    iso === todayIso,
                  )}`}
                >
                  {dayNumber}
                </button>
              )
            })}
          </div>
        ))}
        <div className="flex w-full items-center justify-end gap-2.5 px-1 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg p-2 text-body-m text-neutral-1"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm(pending)
            }}
            className="rounded-lg bg-primary-4 p-2 text-body-m text-neutral-1"
          >
            OK
          </button>
        </div>
      </div>
    </div>
  )
}
