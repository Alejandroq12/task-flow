import { useId, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import avatarUrl from '@/assets/avatar.png'
import { avatarSrc } from '@/lib/avatar'
import { usersQueryOptions } from '@/features/tasks/queries'
import { useDialogFocus } from '@/components/ui/use-dialog-focus'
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
import { DatePicker, DatePickerDialog } from '@/features/tasks/DatePicker'
import { UserIcon } from '@/components/ui/icons'
import {
  CalendarIcon,
  CheckboxBlankIcon,
  CheckboxCheckedIcon,
  CloseIcon,
  EstimateIcon,
  LabelIcon,
} from '@/features/tasks/icons'
import {
  MAX_POSITION,
  formatDue,
  hasUnsavedChanges,
  validateTaskForm,
  type TaskFormField,
  type TaskFormSubmitValues,
  type TaskFormValues,
} from '@/features/tasks/task-form-values'
import type { TaskTag } from '@/graphql/generated/graphql'

type MenuName = 'estimate' | 'assignee' | 'label' | 'status' | 'date' | null

interface TaskFormProps {
  /** Accessible name of the dialog, e.g. "Create task". */
  ariaLabel: string
  initialValues: TaskFormValues
  submitLabel: string
  /** Submit button text while `isPending`, e.g. "Creating…". */
  pendingLabel: string
  /** Shown in the alert when `isError` is set and the form itself is valid. */
  errorMessage: string
  /** Show the status picker (editing only; new tasks start in the backlog). */
  showStatus?: boolean
  /** Show and validate the position input. */
  showPosition?: boolean
  /** A save is in flight: submit and dismissal are disabled. */
  isPending: boolean
  /** The last save failed. */
  isError: boolean
  onSubmit: (values: TaskFormSubmitValues) => void
  onClose: () => void
}

/** Background that marks the option matching the field's current value. */
const selectedTone = (selected: boolean) => (selected ? 'bg-neutral-2/10' : '')

/**
 * Modal form shared by the create and edit task dialogs. It owns the draft
 * values and validation; callers own the mutation and pass its state back in.
 */
export function TaskForm({
  ariaLabel,
  initialValues,
  submitLabel,
  pendingLabel,
  errorMessage,
  showStatus = false,
  showPosition = false,
  isPending,
  isError,
  onSubmit,
  onClose,
}: TaskFormProps) {
  const [name, setName] = useState(initialValues.name)
  const [estimate, setEstimate] = useState(initialValues.estimate)
  const [assigneeId, setAssigneeId] = useState(initialValues.assigneeId)
  const [tags, setTags] = useState(initialValues.tags)
  const [dueDate, setDueDate] = useState(initialValues.dueDate)
  const [status, setStatus] = useState(initialValues.status)
  const [position, setPosition] = useState(initialValues.position)
  const [openMenu, setOpenMenu] = useState<MenuName>(null)
  const [showValidation, setShowValidation] = useState(false)
  const [confirmingDiscard, setConfirmingDiscard] = useState(false)
  const fieldIdPrefix = useId()
  const discardPromptId = useId()
  const fieldId = (field: TaskFormField) => `${fieldIdPrefix}-${field}`

  const users = useQuery(usersQueryOptions)

  const { containerRef, trapFocus } = useDialogFocus(() => {
    if (openMenu !== null) {
      setOpenMenu(null)
    } else if (confirmingDiscard) {
      keepEditing()
    } else {
      dismiss()
    }
  })

  const selectedAssignee = users.data?.users.find((user) => user.id === assigneeId)
  const assigneeOptions = (users.data?.users ?? []).toSorted((a, b) =>
    a.fullName.localeCompare(b.fullName),
  )
  // Placeholder for an assignee we cannot show yet, so an assigned task never
  // looks unassigned while users load or after that request fails.
  const assigneePlaceholder =
    assigneeId === null || selectedAssignee !== undefined
      ? 'Assignee'
      : users.isPending
        ? 'Loading assignee…'
        : 'Unknown assignee'
  const values = { name, estimate, assigneeId, tags, dueDate, status, position }
  const isDirty = hasUnsavedChanges(initialValues, values)
  const issues = validateTaskForm(values, { checkPosition: showPosition })
  const isInvalid = (field: TaskFormField) => issues.some((issue) => issue.field === field)
  const canSubmit = issues.length === 0
  // Problems are listed only once a submit has asked for them, so a title
  // cleared after a failed save keeps showing the save error, not the checklist.
  const showMissing = showValidation && !canSubmit
  const messageId = (field: TaskFormField) => `${fieldId(field)}-message`
  /** Whether a field is invalid and the user has already been told so. */
  const flagged = (field: TaskFormField) => showValidation && isInvalid(field)
  // Each control points at its own message rather than at the whole list.
  const invalidProps = (field: TaskFormField) =>
    flagged(field) ? { 'aria-invalid': true, 'aria-describedby': messageId(field) } : {}
  // Both submit buttons (mobile header and desktop footer) share this state so
  // they can never disagree. Validation problems are reported on click instead.
  const submitDisabled = isPending
  const submitText = isPending ? pendingLabel : submitLabel

  // Closing with edits asks first, so a stray Escape or backdrop click cannot
  // throw away a half-written task.
  const dismiss = () => {
    if (isPending) return
    if (isDirty) setConfirmingDiscard(true)
    else onClose()
  }

  const keepEditing = () => {
    setConfirmingDiscard(false)
    // The prompt is about to unmount with focus inside it; land on the title.
    document.getElementById(fieldId('name'))?.focus()
  }

  const submit = () => {
    if (isPending) return
    // Saving answers a pending "discard?" prompt.
    setConfirmingDiscard(false)
    if (!canSubmit || estimate === null) {
      setShowValidation(true)
      // Take the user straight to the first field to fix, in form order.
      const [firstIssue] = issues
      if (firstIssue !== undefined) document.getElementById(fieldId(firstIssue.field))?.focus()
      return
    }
    onSubmit({ ...values, name: name.trim(), estimate })
  }

  const closeMenu = () => {
    setOpenMenu(null)
  }

  const toggleMenu = (menu: MenuName) => {
    setOpenMenu((current) => (current === menu ? null : menu))
  }

  // Rebuild from TASK_TAGS so chips keep the menu's order, not the click order.
  const toggleTag = (tag: TaskTag) => {
    setTags((current) =>
      TASK_TAGS.filter((item) => (item === tag ? !current.includes(item) : current.includes(item))),
    )
  }

  return (
    <div
      ref={containerRef}
      onKeyDown={trapFocus}
      className="fixed inset-0 z-50 lg:flex lg:items-start lg:justify-center lg:p-4 lg:pt-40"
    >
      <button
        type="button"
        aria-label="Close dialog"
        tabIndex={-1}
        onClick={dismiss}
        className="absolute inset-0 hidden bg-neutral-5/75 lg:block"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        aria-busy={isPending}
        className="relative flex h-full w-full flex-col gap-6 overflow-y-auto bg-neutral-5 p-4 lg:h-auto lg:max-w-148 lg:overflow-visible lg:rounded-lg lg:bg-neutral-3"
      >
        {/* `contents` keeps the dialog's flex layout; the form adds native submission. */}
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            submit()
          }}
          className="contents"
        >
          {openMenu !== null && (
            <button
              type="button"
              aria-label="Close menu"
              tabIndex={-1}
              onClick={closeMenu}
              className="fixed inset-0 z-0 cursor-default"
            />
          )}
          <div className="flex items-center justify-between lg:hidden">
            <button
              type="button"
              aria-label="Close dialog"
              disabled={isPending}
              onClick={dismiss}
              className="-m-2 flex size-10 items-center justify-center text-neutral-2 disabled:opacity-50"
            >
              <CloseIcon className="size-6" />
            </button>
            <button
              type="submit"
              disabled={submitDisabled}
              className="rounded-lg p-2 text-body-m text-neutral-1 disabled:text-neutral-2"
            >
              {submitText}
            </button>
          </div>
          <input
            id={fieldId('name')}
            autoFocus
            aria-label="Task name"
            aria-required="true"
            {...invalidProps('name')}
            placeholder="Task Title"
            autoComplete="off"
            value={name}
            onChange={(event) => {
              setName(event.target.value)
            }}
            className="w-full bg-transparent text-body-xl font-semibold text-neutral-1 placeholder:text-neutral-2 aria-invalid:placeholder:text-primary-4"
          />
          <div className="flex flex-col items-stretch gap-4 lg:flex-row lg:flex-wrap lg:items-center">
            <PopoverField
              className="order-1"
              triggerId={fieldId('estimate')}
              triggerDescribedBy={flagged('estimate') ? messageId('estimate') : undefined}
              triggerLabel={estimate === null ? undefined : `Estimate: ${pointsLabel(estimate)}`}
              isOpen={openMenu === 'estimate'}
              onFocusLeave={closeMenu}
              onToggle={() => {
                toggleMenu('estimate')
              }}
              triggerClassName={`flex w-full items-center gap-2 rounded px-4 py-1 text-body-m text-neutral-1 lg:w-auto ${
                estimate === null ? 'bg-neutral-2/10 font-semibold' : ''
              }`}
              trigger={
                <>
                  <EstimateIcon className="size-6" />
                  {estimate === null ? 'Estimate' : pointsLabel(estimate)}
                </>
              }
            >
              <MenuPanel title="Estimate" className="w-max min-w-31">
                {POINT_ESTIMATES.map((option) => (
                  <button
                    key={option}
                    type="button"
                    aria-current={option === estimate}
                    onClick={() => {
                      setEstimate(option)
                      setOpenMenu(null)
                    }}
                    className={`flex items-center gap-2 px-4 py-1 text-left text-body-m text-neutral-1 hover:bg-neutral-2/10 ${selectedTone(
                      option === estimate,
                    )}`}
                  >
                    <EstimateIcon className="size-6" />
                    {pointsLabel(option)}
                  </button>
                ))}
              </MenuPanel>
            </PopoverField>
            <PopoverField
              className="order-2 lg:order-3"
              triggerLabel={
                tags.length === 0
                  ? undefined
                  : `Labels: ${tags.map((tag) => TAG_META[tag].label).join(', ')}`
              }
              isOpen={openMenu === 'label'}
              onFocusLeave={closeMenu}
              onToggle={() => {
                toggleMenu('label')
              }}
              triggerClassName={
                tags.length === 0
                  ? 'flex w-full items-center gap-2 rounded bg-neutral-2/10 px-4 py-1 text-body-m font-semibold text-neutral-1 lg:w-auto'
                  : 'flex w-full flex-wrap items-center gap-4 lg:w-auto'
              }
              trigger={
                tags.length === 0 ? (
                  <>
                    <LabelIcon className="size-6" />
                    Label
                  </>
                ) : (
                  tags.map((tag) => (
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
                    aria-pressed={tags.includes(tag)}
                    onClick={() => {
                      toggleTag(tag)
                    }}
                    className="flex w-full items-center gap-2 px-4 py-1 text-left text-body-m text-neutral-1 hover:bg-neutral-2/10"
                  >
                    {tags.includes(tag) ? (
                      <CheckboxCheckedIcon className="size-6" />
                    ) : (
                      <CheckboxBlankIcon className="size-6" />
                    )}
                    {TAG_META[tag].label}
                  </button>
                ))}
              </MenuPanel>
            </PopoverField>
            <PopoverField
              className="order-3 lg:order-2"
              triggerLabel={
                selectedAssignee === undefined
                  ? undefined
                  : `Assignee: ${selectedAssignee.fullName}`
              }
              isOpen={openMenu === 'assignee'}
              onFocusLeave={closeMenu}
              onToggle={() => {
                toggleMenu('assignee')
              }}
              triggerClassName={`flex w-full items-center gap-2 rounded px-4 py-1 text-body-m text-neutral-1 lg:w-auto ${
                selectedAssignee === undefined ? 'bg-neutral-2/10 font-semibold' : ''
              }`}
              trigger={
                selectedAssignee === undefined ? (
                  <>
                    <UserIcon className="size-6" />
                    {assigneePlaceholder}
                  </>
                ) : (
                  <>
                    <img
                      className="size-8 rounded-full"
                      src={avatarSrc(selectedAssignee.avatar) ?? avatarUrl}
                      alt=""
                    />
                    {selectedAssignee.fullName}
                  </>
                )
              }
            >
              <MenuPanel title="Assign To..." className="max-h-80 w-60 overflow-y-auto">
                <button
                  type="button"
                  aria-current={assigneeId === null}
                  onClick={() => {
                    setAssigneeId(null)
                    setOpenMenu(null)
                  }}
                  className={`flex h-14 w-full items-center gap-2 px-4 py-1 text-left text-body-m text-neutral-1 hover:bg-neutral-2/10 ${selectedTone(
                    assigneeId === null,
                  )}`}
                >
                  <UserIcon className="size-8" />
                  Unassigned
                </button>
                {users.isPending && (
                  <p role="status" className="px-4 py-2 text-body-m text-neutral-2">
                    Loading users…
                  </p>
                )}
                {users.isError && (
                  <div className="flex items-center justify-between gap-2 px-4 py-2 text-body-m">
                    <p className="text-primary-4">Could not load users.</p>
                    <button
                      type="button"
                      disabled={users.isFetching}
                      onClick={() => {
                        void users.refetch()
                      }}
                      className="text-neutral-1 underline disabled:text-neutral-2"
                    >
                      Retry
                    </button>
                  </div>
                )}
                {users.isSuccess && users.data.users.length === 0 && (
                  <p className="px-4 py-2 text-body-m text-neutral-2">No users to assign yet.</p>
                )}
                {assigneeOptions.map((user) => (
                  <button
                    key={user.id}
                    type="button"
                    aria-current={user.id === assigneeId}
                    onClick={() => {
                      setAssigneeId(user.id)
                      setOpenMenu(null)
                    }}
                    className={`flex h-14 w-full items-center gap-2 px-4 py-1 text-left text-body-m text-neutral-1 hover:bg-neutral-2/10 ${selectedTone(
                      user.id === assigneeId,
                    )}`}
                  >
                    <img
                      className="size-8 rounded-full"
                      src={avatarSrc(user.avatar) ?? avatarUrl}
                      alt=""
                    />
                    {user.fullName}
                  </button>
                ))}
              </MenuPanel>
            </PopoverField>
            <PopoverField
              className="order-4"
              haspopup="dialog"
              triggerId={fieldId('dueDate')}
              triggerDescribedBy={flagged('dueDate') ? messageId('dueDate') : undefined}
              triggerLabel={dueDate === '' ? undefined : `Due date: ${formatDue(dueDate)}`}
              isOpen={openMenu === 'date'}
              onFocusLeave={closeMenu}
              onToggle={() => {
                toggleMenu('date')
              }}
              triggerClassName="flex w-full items-center gap-2 rounded bg-neutral-2/10 px-4 py-1 text-body-m font-semibold text-neutral-1 lg:w-auto"
              trigger={
                <>
                  <CalendarIcon className="size-6" />
                  {dueDate === '' ? 'Due Date' : formatDue(dueDate)}
                </>
              }
            >
              <div className="absolute top-full left-0 z-10 mt-2 hidden lg:block">
                <DatePicker
                  value={dueDate}
                  onSelect={(iso) => {
                    setDueDate(iso)
                    setOpenMenu(null)
                  }}
                />
              </div>
              <div className="fixed inset-x-0 top-1/2 z-10 flex -translate-y-1/2 justify-center px-4 lg:hidden">
                <DatePickerDialog
                  value={dueDate}
                  onCancel={closeMenu}
                  onConfirm={(iso) => {
                    setDueDate(iso)
                    setOpenMenu(null)
                  }}
                />
              </div>
            </PopoverField>
            {showStatus && (
              <PopoverField
                className="order-5"
                triggerLabel={`Status: ${statusTitle(status)}`}
                isOpen={openMenu === 'status'}
                onFocusLeave={closeMenu}
                onToggle={() => {
                  toggleMenu('status')
                }}
                triggerClassName="flex w-full items-center gap-2 rounded bg-neutral-2/10 px-4 py-1 text-body-m font-semibold text-neutral-1 lg:w-auto"
                trigger={statusTitle(status)}
              >
                <MenuPanel title="Status" className="w-max min-w-40">
                  {STATUS_COLUMNS.map((column) => (
                    <button
                      key={column.status}
                      type="button"
                      aria-current={column.status === status}
                      onClick={() => {
                        setStatus(column.status)
                        setOpenMenu(null)
                      }}
                      className={`flex w-full items-center gap-2 px-4 py-1 text-left text-body-m text-neutral-1 hover:bg-neutral-2/10 ${selectedTone(
                        column.status === status,
                      )}`}
                    >
                      {column.title}
                    </button>
                  ))}
                </MenuPanel>
              </PopoverField>
            )}
            {showPosition && (
              <label className="order-6 flex w-full items-center gap-2 rounded bg-neutral-2/10 px-4 py-1 text-body-m font-semibold text-neutral-1 lg:w-auto">
                Position
                <input
                  id={fieldId('position')}
                  type="number"
                  min="0"
                  max={MAX_POSITION}
                  step="1"
                  aria-label="Position"
                  aria-required="true"
                  {...invalidProps('position')}
                  value={position}
                  onChange={(event) => {
                    setPosition(event.target.value)
                  }}
                  className="w-16 bg-transparent text-body-m font-normal text-neutral-1 aria-invalid:text-primary-4"
                />
              </label>
            )}
          </div>
          {(isError || showMissing) && (
            <div
              role="alert"
              className="w-full rounded bg-primary-4/10 px-4 py-2 text-body-m text-primary-4"
            >
              {showMissing ? (
                <ul className="space-y-1">
                  {issues.map((issue) => (
                    <li key={issue.field} id={messageId(issue.field)}>
                      {issue.message}
                    </li>
                  ))}
                </ul>
              ) : (
                errorMessage
              )}
            </div>
          )}
          {confirmingDiscard ? (
            <div
              role="alertdialog"
              aria-labelledby={discardPromptId}
              className="flex flex-wrap items-center justify-end gap-6"
            >
              <p id={discardPromptId} className="mr-auto text-body-m text-neutral-1">
                Discard unsaved changes?
              </p>
              <button
                type="button"
                autoFocus
                onClick={keepEditing}
                className="rounded-lg p-2 text-body-m text-neutral-1"
              >
                Keep editing
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg bg-primary-4 p-2 text-body-m text-neutral-1"
              >
                Discard
              </button>
            </div>
          ) : (
            <div className="hidden items-center gap-6 self-end lg:flex">
              <button
                type="button"
                disabled={isPending}
                onClick={dismiss}
                className="rounded-lg p-2 text-body-m text-neutral-1 disabled:text-neutral-2"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitDisabled}
                className="rounded-lg bg-primary-4 p-2 text-body-m text-neutral-1 disabled:bg-primary-2"
              >
                {submitText}
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  )
}
