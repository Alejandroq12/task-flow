import {
  useEffect,
  useId,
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
import {
  addDays,
  addMonths,
  calendarWeeks,
  formatDayLabel,
  parseIsoDay,
  toIsoDay,
} from '@/lib/date'

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

function useMonthView(value: string) {
  const today = new Date()
  const initial = parseIsoDay(value) ?? today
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

/**
 * Day reached from `date` with a calendar navigation key, or null for other
 * keys. Chords with Alt, Ctrl or Meta are left alone so browser and screen
 * reader shortcuts such as Alt+ArrowLeft (history back) keep working.
 */
function dateForKey(date: Date, event: KeyboardEvent): Date | null {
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
  const monthPrefix = toIsoDay(new Date(viewYear, viewMonth, 1)).slice(0, 8)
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
    const from = parseIsoDay(event.target.dataset.iso ?? '')
    if (from === null) return
    const to = dateForKey(from, event)
    if (to === null) return
    event.preventDefault()
    const iso = toIsoDay(to)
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

/** Shortcuts offered under the calendar, relative to today. */
const QUICK_PICKS = [
  { label: 'Today', days: 0 },
  { label: 'Tomorrow', days: 1 },
  { label: 'Next week', days: 7 },
] as const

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

/** Quick-pick buttons, each described by the full day it chooses. */
function QuickPicks({
  today,
  buttonClassName,
  onPick,
}: {
  today: Date
  buttonClassName: string
  onPick: (date: Date) => void
}) {
  return QUICK_PICKS.map(({ label, days }) => {
    const date = addDays(today, days)
    return (
      <button
        key={label}
        type="button"
        title={formatDayLabel(date)}
        onClick={() => {
          onPick(date)
        }}
        className={buttonClassName}
      >
        {label}
      </button>
    )
  })
}

/**
 * Compact desktop calendar. Clicking a day (or a quick pick such as Today)
 * reports it right away through `onSelect`; `value` is a YYYY-MM-DD string or
 * '' for none.
 */
export function DatePicker({ value, onSelect }: DatePickerProps) {
  const { today, viewYear, viewMonth, moveView, showMonthOf } = useMonthView(value)
  const todayIso = toIsoDay(today)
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
  const weeks = calendarWeeks(viewYear, viewMonth, 6)
  const monthLabelId = useId()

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
        <span
          id={monthLabelId}
          aria-live="polite"
          className="text-picker font-semibold text-neutral-1"
        >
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
        role="grid"
        aria-labelledby={monthLabelId}
        onKeyDown={onKeyDown}
        onFocus={onFocus}
        className="flex w-full flex-col px-3 py-2"
      >
        <div role="row" className="flex w-full">
          {WEEKDAYS.map((weekday) => (
            <div
              key={weekday}
              role="columnheader"
              aria-label={weekday}
              className="flex flex-1 justify-center px-1.5 py-0.75"
            >
              <span className="w-6 text-center text-picker text-neutral-1">
                {weekday.slice(0, 2)}
              </span>
            </div>
          ))}
        </div>
        {weeks.map((week, row) => (
          <div key={row} role="row" className="flex w-full">
            {week.map((day) => {
              const iso = toIsoDay(day)
              return (
                <div
                  key={iso}
                  role="gridcell"
                  className="flex flex-1 justify-center px-1.5 py-0.75"
                >
                  <button
                    type="button"
                    aria-label={formatDayLabel(day)}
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
      <div className="flex w-full justify-center gap-4 py-2.25">
        <QuickPicks
          today={today}
          buttonClassName="text-picker text-primary-3"
          onPick={(date) => {
            // Bring the day into view for callers that keep the picker open.
            showMonthOf(date)
            onSelect(toIsoDay(date))
          }}
        />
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
 * Full-width mobile calendar. Days and quick picks only stage a choice; OK
 * reports it through `onConfirm` and Cancel discards it. Starts on `value`, or
 * today when empty.
 */
export function DatePickerDialog({ value, onCancel, onConfirm }: DatePickerDialogProps) {
  const { today, initial, viewYear, viewMonth, moveView, showMonthOf } = useMonthView(value)
  const [pending, setPending] = useState(toIsoDay(initial))
  const todayIso = toIsoDay(today)
  const { gridRef, onKeyDown, onFocus, tabIndexFor } = useDayGrid(
    viewYear,
    viewMonth,
    showMonthOf,
    [pending, todayIso],
  )

  const pendingDate = parseIsoDay(pending) ?? initial
  const headline = pendingDate.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })
  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  })
  const weeks = calendarWeeks(viewYear, viewMonth)
  const monthLabelId = useId()

  return (
    <div role="dialog" aria-label="Choose due date" className="flex w-80 flex-col bg-neutral-5">
      <div className="flex w-full flex-col bg-primary-4 px-8 py-4">
        <span className="text-body-s leading-6 font-bold text-primary-1">
          {pendingDate.getFullYear()}
        </span>
        <span className="text-date-display font-bold text-neutral-1">{headline}</span>
      </div>
      <div className="flex w-full flex-col items-center border-x border-b border-neutral-2 px-5 py-6">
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
            id={monthLabelId}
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
        <div
          ref={gridRef}
          role="grid"
          aria-labelledby={monthLabelId}
          onKeyDown={onKeyDown}
          onFocus={onFocus}
          className="flex w-full flex-col"
        >
          <div role="row" className="flex w-full">
            {WEEKDAYS.map((weekday) => (
              <span
                key={weekday}
                role="columnheader"
                aria-label={weekday}
                className="flex h-10 flex-1 items-center justify-center text-body-s leading-6 font-bold text-neutral-2"
              >
                {weekday.charAt(0)}
              </span>
            ))}
          </div>
          {weeks.map((week, row) => (
            <div key={row} role="row" className="flex w-full">
              {week.map((date, column) => {
                if (date.getMonth() !== viewMonth) {
                  return <span key={column} role="gridcell" className="h-10 flex-1" />
                }
                const iso = toIsoDay(date)
                return (
                  <span key={column} role="gridcell" className="flex h-10 flex-1">
                    <button
                      type="button"
                      aria-label={formatDayLabel(date)}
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
                      {date.getDate()}
                    </button>
                  </span>
                )
              })}
            </div>
          ))}
        </div>
        <div className="flex w-full justify-center gap-4 pt-2">
          <QuickPicks
            today={today}
            buttonClassName="rounded-lg p-2 text-body-s leading-6 font-bold text-primary-3"
            onPick={(date) => {
              showMonthOf(date)
              setPending(toIsoDay(date))
            }}
          />
        </div>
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
