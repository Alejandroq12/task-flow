import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { AssigneeAvatar } from '@/features/tasks/AssigneeAvatar'
import { usersQueryOptions } from '@/features/tasks/queries'
import { MenuPanel } from '@/features/tasks/MenuPanel'
import { PopoverField } from '@/features/tasks/PopoverField'
import {
  POINT_ESTIMATES,
  STATUS_COLUMNS,
  TAG_META,
  TASK_TAGS,
  pointsLabel,
  statusTitle,
} from '@/features/tasks/task-display'
import { formatDue } from '@/features/tasks/task-form-values'
import { DatePicker, DatePickerDialog } from '@/features/tasks/DatePicker'
import { UserIcon } from '@/components/ui/icons'
import {
  CalendarIcon,
  CheckboxBlankIcon,
  CheckboxCheckedIcon,
  EstimateIcon,
  LabelIcon,
} from '@/features/tasks/icons'
import type { PointEstimate, Status, TaskTag } from '@/graphql/generated/graphql'

/**
 * Open state shared by every popover field of TaskForm, which decides which
 * one is open so that opening a field closes the others.
 */
export interface FieldMenuProps {
  /** Tailwind order classes placing the field in the form's layout. */
  className: string
  isOpen: boolean
  onToggle: () => void
  onClose: () => void
  /** The form is saving: the trigger is shown as unavailable and does not open. */
  disabled?: boolean
}

/** Ids a validated field needs: its trigger's own, and its error message's. */
interface ValidatedFieldProps {
  triggerId: string
  /** Id of the field's validation message while it is shown. */
  describedBy?: string
}

/**
 * Classes for a menu option; `selected` shades the one matching the field's
 * current value and `extra` adds per-picker sizing.
 */
const optionClass = (selected = false, extra = '') =>
  `flex w-full items-center gap-2 px-4 py-1 text-left text-body-m text-neutral-1 hover:bg-neutral-2/10 ${
    selected ? 'bg-neutral-2/10' : ''
  } ${extra}`

const SHADED_TRIGGER =
  'flex w-full items-center gap-2 rounded bg-neutral-2/10 px-4 py-1 text-body-m font-semibold text-neutral-1 lg:w-auto'

/**
 * Outline for a trigger whose field failed validation, so sighted users see
 * which picker to fix, as the title shows it with a red placeholder.
 * (aria-invalid does not apply to buttons; the message describes it instead.)
 */
const invalidRing = (describedBy: string | undefined) =>
  describedBy === undefined ? '' : 'ring-1 ring-primary-4 ring-inset'

export function EstimateField({
  value,
  onChange,
  triggerId,
  describedBy,
  className,
  isOpen,
  onToggle,
  onClose,
  disabled,
}: FieldMenuProps &
  ValidatedFieldProps & {
    value: PointEstimate | null
    onChange: (estimate: PointEstimate) => void
  }) {
  return (
    <PopoverField
      className={className}
      triggerId={triggerId}
      triggerDescribedBy={describedBy}
      triggerLabel={value === null ? undefined : `Estimate: ${pointsLabel(value)}`}
      isOpen={isOpen}
      disabled={disabled}
      onFocusLeave={onClose}
      onToggle={onToggle}
      triggerClassName={`flex w-full items-center gap-2 rounded px-4 py-1 text-body-m text-neutral-1 lg:w-auto ${
        value === null ? 'bg-neutral-2/10 font-semibold' : ''
      } ${invalidRing(describedBy)}`}
      trigger={
        <>
          <EstimateIcon className="size-6" />
          {value === null ? 'Estimate' : pointsLabel(value)}
        </>
      }
    >
      <MenuPanel title="Estimate" className="w-max min-w-31">
        {POINT_ESTIMATES.map((option) => (
          <button
            key={option}
            type="button"
            aria-current={option === value}
            onClick={() => {
              onChange(option)
              onClose()
            }}
            className={optionClass(option === value)}
          >
            <EstimateIcon className="size-6" />
            {pointsLabel(option)}
          </button>
        ))}
      </MenuPanel>
    </PopoverField>
  )
}

/** Multi-select: the menu stays open while tags are toggled. */
export function LabelField({
  value,
  onChange,
  className,
  isOpen,
  onToggle,
  onClose,
  disabled,
}: FieldMenuProps & { value: TaskTag[]; onChange: (tags: TaskTag[]) => void }) {
  // Rebuild from TASK_TAGS so chips keep the menu's order, not the click order.
  const toggleTag = (tag: TaskTag) => {
    onChange(
      TASK_TAGS.filter((item) => (item === tag ? !value.includes(item) : value.includes(item))),
    )
  }

  return (
    <PopoverField
      className={className}
      triggerLabel={
        value.length === 0
          ? undefined
          : `Labels: ${value.map((tag) => TAG_META[tag].label).join(', ')}`
      }
      isOpen={isOpen}
      disabled={disabled}
      onFocusLeave={onClose}
      onToggle={onToggle}
      triggerClassName={
        value.length === 0 ? SHADED_TRIGGER : 'flex w-full flex-wrap items-center gap-4 lg:w-auto'
      }
      trigger={
        value.length === 0 ? (
          <>
            <LabelIcon className="size-6" />
            Label
          </>
        ) : (
          value.map((tag) => (
            <span
              key={tag}
              className="rounded bg-neutral-2/10 px-4 py-1 text-body-m font-semibold text-neutral-1"
            >
              {TAG_META[tag].label}
            </span>
          ))
        )
      }
    >
      <MenuPanel title="Tag Title" className="w-max min-w-58">
        {TASK_TAGS.map((tag) => (
          <button
            key={tag}
            type="button"
            aria-pressed={value.includes(tag)}
            onClick={() => {
              toggleTag(tag)
            }}
            className={optionClass()}
          >
            {value.includes(tag) ? (
              <CheckboxCheckedIcon className="size-6" />
            ) : (
              <CheckboxBlankIcon className="size-6" />
            )}
            {TAG_META[tag].label}
          </button>
        ))}
      </MenuPanel>
    </PopoverField>
  )
}

/** Assignee picker; loads the users it offers. */
export function AssigneeField({
  value,
  onChange,
  className,
  isOpen,
  onToggle,
  onClose,
  disabled,
}: FieldMenuProps & { value: string | null; onChange: (assigneeId: string | null) => void }) {
  const users = useQuery(usersQueryOptions)
  // A retry of a failed first load puts the query back in pending and clears
  // its error; keep the error row (and the focused Retry) up while it runs.
  const loadFailed = users.isLoadingError || (users.isPending && users.errorUpdateCount > 0)

  const selected = users.data?.users.find((user) => user.id === value)
  // The form re-renders on every keystroke in the title; sort only when the users change.
  const options = useMemo(
    () => (users.data?.users ?? []).toSorted((a, b) => a.fullName.localeCompare(b.fullName)),
    [users.data],
  )
  // Placeholder for an assignee we cannot show, so an assigned task never
  // looks unassigned while users load, after that request fails, or when the
  // assigned user is no longer in the list.
  const placeholder =
    value === null || selected !== undefined
      ? 'Assignee'
      : users.isPending
        ? 'Loading assignee…'
        : users.isLoadingError
          ? 'Assignee unavailable'
          : 'Unknown assignee'

  const choose = (assigneeId: string | null) => {
    onChange(assigneeId)
    onClose()
  }

  return (
    <PopoverField
      className={className}
      triggerLabel={selected === undefined ? undefined : `Assignee: ${selected.fullName}`}
      // Once users arrive, focus the assigned one instead of Unassigned, and
      // recover focus from a Retry button that unmounts on success.
      contentKey={users.status}
      isOpen={isOpen}
      disabled={disabled}
      onFocusLeave={onClose}
      onToggle={onToggle}
      triggerClassName={`flex w-full items-center gap-2 rounded px-4 py-1 text-body-m text-neutral-1 lg:w-auto ${
        selected === undefined ? 'bg-neutral-2/10 font-semibold' : ''
      }`}
      trigger={
        selected === undefined ? (
          <>
            <UserIcon className="size-6" />
            {placeholder}
          </>
        ) : (
          <>
            <AssigneeAvatar avatar={selected.avatar} alt="" />
            {selected.fullName}
          </>
        )
      }
    >
      <MenuPanel title="Assign To..." className="max-h-80 w-60 overflow-y-auto">
        <button
          type="button"
          aria-current={value === null}
          onClick={() => {
            choose(null)
          }}
          className={optionClass(value === null, 'h-14')}
        >
          <UserIcon className="size-8" />
          Unassigned
        </button>
        {users.isPending && !loadFailed && (
          <p role="status" className="px-4 py-2 text-body-m text-neutral-2">
            Loading users…
          </p>
        )}
        {/* Only a failed first load: a failed background refetch keeps the
            users already listed, which are still worth picking from. */}
        {loadFailed && (
          <div className="flex items-center justify-between gap-2 px-4 py-2 text-body-m">
            <p role="alert" className="text-primary-4">
              Could not load users.
            </p>
            {/* aria-disabled rather than disabled: disabling the focused button
                would drop focus out of the menu while the retry runs. */}
            <button
              type="button"
              aria-disabled={users.isFetching}
              onClick={() => {
                if (!users.isFetching) void users.refetch()
              }}
              className="text-neutral-1 underline aria-disabled:text-neutral-2"
            >
              {users.isFetching ? 'Retrying…' : 'Retry'}
            </button>
          </div>
        )}
        {users.data?.users.length === 0 && (
          <p className="px-4 py-2 text-body-m text-neutral-2">No users to assign yet.</p>
        )}
        {options.map((user) => (
          <button
            key={user.id}
            type="button"
            aria-current={user.id === value}
            onClick={() => {
              choose(user.id)
            }}
            className={optionClass(user.id === value, 'h-14')}
          >
            <AssigneeAvatar avatar={user.avatar} alt="" />
            {user.fullName}
          </button>
        ))}
      </MenuPanel>
    </PopoverField>
  )
}

/** Due date picker: an inline calendar on desktop, a confirm dialog on mobile. */
export function DueDateField({
  value,
  onChange,
  triggerId,
  describedBy,
  className,
  isOpen,
  onToggle,
  onClose,
  disabled,
}: FieldMenuProps & ValidatedFieldProps & { value: string; onChange: (iso: string) => void }) {
  const choose = (iso: string) => {
    onChange(iso)
    onClose()
  }

  return (
    <PopoverField
      className={className}
      haspopup="dialog"
      triggerId={triggerId}
      triggerDescribedBy={describedBy}
      triggerLabel={value === '' ? undefined : `Due date: ${formatDue(value)}`}
      isOpen={isOpen}
      disabled={disabled}
      onFocusLeave={onClose}
      onToggle={onToggle}
      triggerClassName={`${SHADED_TRIGGER} ${invalidRing(describedBy)}`}
      trigger={
        <>
          <CalendarIcon className="size-6" />
          {value === '' ? 'Due Date' : formatDue(value)}
        </>
      }
    >
      <div className="absolute top-full left-0 z-10 mt-2 hidden lg:block">
        <DatePicker value={value} onSelect={choose} />
      </div>
      <div className="fixed inset-x-0 top-1/2 z-10 flex -translate-y-1/2 justify-center px-4 lg:hidden">
        <DatePickerDialog value={value} onCancel={onClose} onConfirm={choose} />
      </div>
    </PopoverField>
  )
}

export function StatusField({
  value,
  onChange,
  className,
  isOpen,
  onToggle,
  onClose,
  disabled,
}: FieldMenuProps & { value: Status; onChange: (status: Status) => void }) {
  return (
    <PopoverField
      className={className}
      triggerLabel={`Status: ${statusTitle(value)}`}
      isOpen={isOpen}
      disabled={disabled}
      onFocusLeave={onClose}
      onToggle={onToggle}
      triggerClassName={SHADED_TRIGGER}
      trigger={statusTitle(value)}
    >
      <MenuPanel title="Status" className="w-max min-w-40">
        {STATUS_COLUMNS.map((column) => (
          <button
            key={column.status}
            type="button"
            aria-current={column.status === value}
            onClick={() => {
              onChange(column.status)
              onClose()
            }}
            className={optionClass(column.status === value)}
          >
            {column.title}
          </button>
        ))}
      </MenuPanel>
    </PopoverField>
  )
}
