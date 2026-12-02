import { useId, useState, type ReactNode } from 'react'
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
  ChevronThinRightIcon,
} from '@/features/tasks/icons'
import {
  addDays,
  calendarWeeks,
  formatDayLabel,
  formatMonthYear,
  formatShortDay,
  isDayInRange,
  localDay,
  parseIsoDay,
  toIsoDay,
  type DayRange,
} from '@/lib/date'
import { useDayGrid, useMonthView } from '@/features/tasks/date-picker-grid'

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** Shortcuts offered under the calendar, relative to today. */
const QUICK_PICKS = [
  { label: 'Today', days: 0 },
  { label: 'Tomorrow', days: 1 },
  { label: 'Next week', days: 7 },
] as const

/** Hover tint for days that are neither selected nor disabled. */
const DAY_HOVER = 'enabled:hover:bg-neutral-2/10'

// Every day carries a 1px border in place of 1px padding, so outlining today
// does not make its week 2px taller. The border stays transparent except on
// today: primary on its own, and the text colour once today is selected, so
// the selected fill does not hide which day is today.
const dayTone = (selected: boolean, isToday: boolean, inMonth: boolean) => {
  if (selected) {
    return `${isToday ? 'border-neutral-1' : 'border-transparent'} bg-primary-4 text-neutral-1`
  }
  if (isToday) return `border-primary-4 text-neutral-1 ${DAY_HOVER}`
  return `border-transparent ${inMonth ? 'text-neutral-1' : 'text-neutral-2'} ${DAY_HOVER}`
}

interface DatePickerProps extends DayRange {
  value: string
  onSelect: (iso: string) => void
}

/** Month or year arrow; `className` sizes it and `children` is its icon. */
function NavButton({
  label,
  delta,
  onNav,
  canNav,
  className,
  children,
}: {
  label: string
  delta: number
  onNav: (delta: number) => void
  canNav: (delta: number) => boolean
  className: string
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      // aria-disabled rather than disabled keeps focus on the button when it
      // reaches the last allowed month; onNav ignores the press.
      aria-disabled={!canNav(delta)}
      onClick={() => {
        onNav(delta)
      }}
      className={`flex items-center justify-center text-neutral-1 aria-disabled:opacity-40 ${className}`}
    >
      {children}
    </button>
  )
}

/** Quick-pick buttons, each described by the full day it chooses. */
function QuickPicks({
  today,
  range,
  buttonClassName,
  onPick,
}: {
  today: Date
  range: DayRange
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
        disabled={!isDayInRange(toIsoDay(date), range)}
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
 * '' for none. Days outside the optional `min`/`max` bounds are disabled.
 */
export function DatePicker({ value, onSelect, min, max }: DatePickerProps) {
  const range = { min, max }
  const { today, viewYear, viewMonth, moveView, canMoveView, showMonthOf } = useMonthView(
    value,
    range,
  )
  const todayIso = toIsoDay(today)
  const { gridRef, onKeyDown, onFocus, tabIndexFor, focusDay } = useDayGrid({
    viewYear,
    viewMonth,
    showMonthOf,
    selected: value,
    today: todayIso,
    range,
  })

  const monthLabel = formatMonthYear(localDay(viewYear, viewMonth, 1), 'short')
  const weeks = calendarWeeks(viewYear, viewMonth, 6)
  const monthLabelId = useId()

  return (
    <div
      role="dialog"
      aria-label="Choose due date"
      className="flex w-70 flex-col rounded border border-neutral-2 bg-neutral-5 shadow-depth-4"
    >
      <div className="flex w-full items-center justify-between px-1 py-1.25">
        <div className="flex items-center gap-1">
          <NavButton
            label="Previous year"
            delta={-12}
            onNav={moveView}
            canNav={canMoveView}
            className="size-6"
          >
            <ChevronsLeftIcon className="size-4" />
          </NavButton>
          <NavButton
            label="Previous month"
            delta={-1}
            onNav={moveView}
            canNav={canMoveView}
            className="size-6"
          >
            <ChevronLeftIcon className="size-4" />
          </NavButton>
        </div>
        <span
          id={monthLabelId}
          aria-live="polite"
          className="text-picker font-semibold text-neutral-1"
        >
          {monthLabel}
        </span>
        <div className="flex items-center gap-1">
          <NavButton
            label="Next month"
            delta={1}
            onNav={moveView}
            canNav={canMoveView}
            className="size-6"
          >
            <ChevronRightIcon className="size-4" />
          </NavButton>
          <NavButton
            label="Next year"
            delta={12}
            onNav={moveView}
            canNav={canMoveView}
            className="size-6"
          >
            <ChevronsRightIcon className="size-4" />
          </NavButton>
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
                    disabled={!isDayInRange(iso, range)}
                    aria-current={iso === todayIso ? 'date' : undefined}
                    aria-pressed={iso === value}
                    onClick={() => {
                      // Like a quick pick, a day shown from a neighbouring
                      // month brings that month into view for callers that
                      // keep the picker open, with focus following the day.
                      if (day.getMonth() !== viewMonth) focusDay(iso)
                      onSelect(iso)
                    }}
                    className={`w-6 rounded-xs border text-center text-picker disabled:opacity-40 ${dayTone(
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
      <div
        role="group"
        aria-label="Quick picks"
        className="flex w-full justify-center gap-4 py-2.25"
      >
        <QuickPicks
          today={today}
          range={range}
          buttonClassName="text-picker text-primary-3 disabled:opacity-40"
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
  if (selected) return isToday ? 'border-2 border-neutral-1 bg-primary-4' : 'bg-primary-4'
  if (isToday) return `border-2 border-primary-3 ${DAY_HOVER}`
  return DAY_HOVER
}

interface DatePickerDialogProps extends DayRange {
  value: string
  onCancel: () => void
  onConfirm: (iso: string) => void
}

/**
 * Full-width mobile calendar. Days and quick picks only stage a choice; OK
 * reports it through `onConfirm` and Cancel discards it. Starts on `value`, or
 * today (pulled into the optional `min`/`max` bounds) when empty.
 */
export function DatePickerDialog({ value, onCancel, onConfirm, min, max }: DatePickerDialogProps) {
  const range = { min, max }
  const { today, initial, viewYear, viewMonth, moveView, canMoveView, showMonthOf } = useMonthView(
    value,
    range,
  )
  const [pending, setPending] = useState(toIsoDay(initial))
  const todayIso = toIsoDay(today)
  const { gridRef, onKeyDown, onFocus, tabIndexFor } = useDayGrid({
    viewYear,
    viewMonth,
    showMonthOf,
    selected: pending,
    today: todayIso,
    range,
  })

  const pendingDate = parseIsoDay(pending) ?? initial
  const monthLabel = formatMonthYear(localDay(viewYear, viewMonth, 1), 'long')
  const weeks = calendarWeeks(viewYear, viewMonth)
  const monthLabelId = useId()

  return (
    <div role="dialog" aria-label="Choose due date" className="flex w-80 flex-col bg-neutral-5">
      {/* Announced as a whole, so a quick pick that stages a day without moving
          focus is still read out: in full, as the day buttons are named, rather
          than as the abbreviated year-then-day headline. */}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="flex w-full flex-col bg-primary-4 px-8 py-4"
      >
        <span className="sr-only">{formatDayLabel(pendingDate)}</span>
        <span aria-hidden="true" className="text-body-s leading-6 font-bold text-primary-1">
          {pendingDate.getFullYear()}
        </span>
        <span aria-hidden="true" className="text-date-display font-bold text-neutral-1">
          {formatShortDay(pendingDate)}
        </span>
      </div>
      <div className="flex w-full flex-col items-center border-x border-b border-neutral-2 px-5 py-6">
        <div className="flex w-full items-center">
          <NavButton
            label="Previous month"
            delta={-1}
            onNav={moveView}
            canNav={canMoveView}
            className="size-10"
          >
            <ChevronThinRightIcon className="size-6 rotate-180" />
          </NavButton>
          <span
            id={monthLabelId}
            aria-live="polite"
            className="flex-1 px-3 py-2 text-center text-body-s leading-6 font-bold text-neutral-2"
          >
            {monthLabel}
          </span>
          <NavButton
            label="Next month"
            delta={1}
            onNav={moveView}
            canNav={canMoveView}
            className="size-10"
          >
            <ChevronThinRightIcon className="size-6" />
          </NavButton>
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
              {week.map((date) => {
                // Keyed by day, not column: a reused button would keep focus
                // while turning into another day, so paging from February 1 to
                // March 1 (same cell) would fire no focus event to announce it.
                const iso = toIsoDay(date)
                if (date.getMonth() !== viewMonth) {
                  return <span key={iso} role="gridcell" className="h-10 flex-1" />
                }
                return (
                  <span key={iso} role="gridcell" className="flex h-10 flex-1">
                    <button
                      type="button"
                      aria-label={formatDayLabel(date)}
                      data-iso={iso}
                      tabIndex={tabIndexFor(iso)}
                      disabled={!isDayInRange(iso, range)}
                      aria-current={iso === todayIso ? 'date' : undefined}
                      aria-pressed={iso === pending}
                      onClick={() => {
                        setPending(iso)
                      }}
                      className={`flex h-10 flex-1 items-center justify-center rounded text-body-s leading-6 font-bold text-neutral-1 disabled:opacity-40 ${dialogDayTone(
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
        <div
          role="group"
          aria-label="Quick picks"
          className="flex w-full justify-center gap-4 pt-2"
        >
          <QuickPicks
            today={today}
            range={range}
            buttonClassName="rounded-lg p-2 text-body-s leading-6 font-bold text-primary-3 disabled:opacity-40"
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
