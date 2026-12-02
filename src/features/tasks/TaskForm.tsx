import { useEffect, useId, useRef, useState } from 'react'
import { useDialogFocus } from '@/components/ui/use-dialog-focus'
import { CloseIcon } from '@/features/tasks/icons'
import { TaskFormAlert } from '@/features/tasks/task-form-alert'
import { DiscardPrompt } from '@/features/tasks/task-form-discard-prompt'
import { PositionField } from '@/features/tasks/task-form-position'
import { useUnloadGuard } from '@/features/tasks/task-form-unload-guard'
import {
  AssigneeField,
  DueDateField,
  EstimateField,
  LabelField,
  StatusField,
} from '@/features/tasks/task-form-fields'
import {
  hasUnsavedChanges,
  validateTaskForm,
  type TaskFormField,
  type TaskFormSubmitValues,
  type TaskFormValues,
} from '@/features/tasks/task-form-values'

type MenuName = 'estimate' | 'assignee' | 'label' | 'status' | 'date'

interface TaskFormProps {
  /** Accessible name of the dialog, e.g. "Create task". */
  ariaLabel: string
  /** Starting draft, read once on mount; later changes do not reset the form. */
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
  /** Called with valid values; a blocked submit lists the problems instead. */
  onSubmit: (values: TaskFormSubmitValues) => void
  /**
   * Called when the user leaves the form. With unsaved edits the form first
   * asks to discard them, and it never calls this while `isPending`.
   */
  onClose: () => void
}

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
  // Callers build initialValues inline, and a refetch can change the task
  // behind an open edit form; keep comparing against what the draft started from.
  const [initial] = useState(initialValues)
  const [values, setValues] = useState(initial)
  const [openMenu, setOpenMenu] = useState<MenuName | null>(null)
  const [showValidation, setShowValidation] = useState(false)
  const [confirmingDiscard, setConfirmingDiscard] = useState(false)
  /** The control focused when the discard prompt opened. */
  const promptOpenerRef = useRef<HTMLElement | null>(null)
  /** The control a save was started from, until that save settles. */
  const saveOriginRef = useRef<HTMLElement | null>(null)
  const fieldIdPrefix = useId()
  const fieldId = (field: TaskFormField) => `${fieldIdPrefix}-${field}`
  const titleId = fieldId('name')
  const focusField = (field: TaskFormField) => {
    document.getElementById(fieldId(field))?.focus()
  }

  /** Setter for one draft value, e.g. `setField('estimate')`. */
  const setField =
    <K extends keyof TaskFormValues>(field: K) =>
    (value: TaskFormValues[K]) => {
      // A save in flight sends the values it started with and closes the form
      // once it succeeds, so an edit made meanwhile (easy while offline and
      // waiting for a connection) would be silently lost. Hold the draft still.
      if (isPending) return
      setValues((current) => ({ ...current, [field]: value }))
    }

  const isDirty = hasUnsavedChanges(initial, values)
  // Closing the tab or reloading would lose edits as surely as Escape would.
  useUnloadGuard(isDirty)
  const issues = validateTaskForm(values, { checkPosition: showPosition })
  const isInvalid = (field: TaskFormField) => issues.some((issue) => issue.field === field)
  const canSubmit = issues.length === 0
  // Problems are listed only once a submit has asked for them, so a title
  // cleared after a failed save keeps showing the save error, not the checklist.
  const showMissing = showValidation && !canSubmit
  const messageId = (field: TaskFormField) => `${fieldId(field)}-message`
  /**
   * Id of a field's validation message once the user has been told it is
   * invalid; each control points at its own message, not at the whole list.
   */
  const describedBy = (field: TaskFormField) =>
    showValidation && isInvalid(field) ? messageId(field) : undefined
  const titleMessageId = describedBy('name')
  // Both submit buttons (mobile header and desktop footer) share this state so
  // they can never disagree. Validation problems are reported on click instead.
  const submitDisabled = isPending
  const submitText = isPending ? pendingLabel : submitLabel

  // Closing with edits asks first, so a stray Escape or backdrop click cannot
  // throw away a half-written task.
  const dismiss = () => {
    if (isPending) return
    if (!isDirty) {
      onClose()
      return
    }
    if (!confirmingDiscard) {
      const active = document.activeElement
      promptOpenerRef.current = active instanceof HTMLElement ? active : null
    }
    setConfirmingDiscard(true)
  }

  const keepEditing = () => {
    setConfirmingDiscard(false)
    // The prompt is about to unmount with focus inside it. Go back to where the
    // user was, unless that control is gone or outside the Tab order (the
    // desktop Cancel button the prompt replaced, the backdrop); then the title.
    const opener = promptOpenerRef.current
    promptOpenerRef.current = null
    const canReturn = opener !== null && opener.isConnected && opener.tabIndex >= 0
    ;(canReturn ? opener : document.getElementById(titleId))?.focus()
  }

  // Escape peels back one layer at a time: an open menu, then the discard
  // prompt, then the dialog itself.
  const { containerRef, trapFocus } = useDialogFocus(() => {
    if (openMenu !== null) {
      setOpenMenu(null)
    } else if (confirmingDiscard) {
      keepEditing()
    } else {
      dismiss()
    }
  })

  // The submit buttons are disabled while saving, which drops the focus of the
  // one that was clicked onto <body>, outside the dialog's focus trap. If the
  // form is still open once the save settles (it failed), put focus back.
  useEffect(() => {
    if (isPending) return
    const origin = saveOriginRef.current
    saveOriginRef.current = null
    const active = document.activeElement
    if (origin === null || (active !== null && active !== document.body)) return
    const canReturn = origin.isConnected && containerRef.current?.contains(origin) === true
    ;(canReturn ? origin : document.getElementById(titleId))?.focus()
  }, [isPending, titleId, containerRef])

  const submit = () => {
    if (isPending) return
    // Saving answers a pending "discard?" prompt, and focus inside it must
    // not be lost when it unmounts.
    if (confirmingDiscard) keepEditing()
    const { name, estimate } = values
    if (!canSubmit || estimate === null) {
      setShowValidation(true)
      // Take the user straight to the first field to fix, in form order.
      const [firstIssue] = issues
      if (firstIssue !== undefined) focusField(firstIssue.field)
      return
    }
    const active = document.activeElement
    saveOriginRef.current = active instanceof HTMLElement ? active : null
    // Ctrl+Enter can save from inside an open menu, whose options are now
    // locked along with the rest of the draft.
    setOpenMenu(null)
    onSubmit({ ...values, name: name.trim(), estimate })
  }

  const closeMenu = () => {
    setOpenMenu(null)
  }

  const toggleMenu = (menu: MenuName) => {
    setOpenMenu((current) => (current === menu ? null : menu))
  }

  const menuProps = (menu: MenuName) => ({
    isOpen: openMenu === menu,
    onToggle: () => {
      if (!isPending) toggleMenu(menu)
    },
    onClose: closeMenu,
  })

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
          onKeyDown={(event) => {
            // Ctrl/Cmd+Enter saves from anywhere, e.g. while a picker trigger has
            // focus and a plain Enter would open it instead.
            if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
              event.preventDefault()
              submit()
            }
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
              aria-keyshortcuts="Control+Enter Meta+Enter"
              className="rounded-lg p-2 text-body-m text-neutral-1 disabled:text-neutral-2"
            >
              {submitText}
            </button>
          </div>
          <input
            id={titleId}
            autoFocus
            aria-label="Task name"
            aria-required="true"
            aria-invalid={titleMessageId === undefined ? undefined : true}
            aria-describedby={titleMessageId}
            placeholder="Task Name"
            autoComplete="off"
            readOnly={isPending}
            value={values.name}
            onChange={(event) => {
              setField('name')(event.target.value)
            }}
            className="w-full bg-transparent text-body-xl font-semibold text-neutral-1 placeholder:text-neutral-2 aria-invalid:placeholder:text-primary-4"
          />
          <div className="flex flex-col items-stretch gap-4 lg:flex-row lg:flex-wrap lg:items-center">
            <EstimateField
              className="order-1"
              {...menuProps('estimate')}
              value={values.estimate}
              onChange={setField('estimate')}
              triggerId={fieldId('estimate')}
              describedBy={describedBy('estimate')}
            />
            <LabelField
              className="order-2 lg:order-3"
              {...menuProps('label')}
              value={values.tags}
              onChange={setField('tags')}
            />
            <AssigneeField
              className="order-3 lg:order-2"
              {...menuProps('assignee')}
              value={values.assigneeId}
              onChange={setField('assigneeId')}
            />
            <DueDateField
              className="order-4"
              {...menuProps('date')}
              value={values.dueDate}
              onChange={setField('dueDate')}
              triggerId={fieldId('dueDate')}
              describedBy={describedBy('dueDate')}
            />
            {showStatus && (
              <StatusField
                className="order-5"
                {...menuProps('status')}
                value={values.status}
                onChange={setField('status')}
              />
            )}
            {showPosition && (
              <PositionField
                className="order-6"
                id={fieldId('position')}
                readOnly={isPending}
                value={values.position}
                onChange={setField('position')}
                describedBy={describedBy('position')}
              />
            )}
          </div>
          {(isError || showMissing) && (
            <TaskFormAlert
              issues={showMissing ? issues : []}
              errorMessage={errorMessage}
              messageId={messageId}
              onSelectIssue={focusField}
            />
          )}
          {confirmingDiscard ? (
            <DiscardPrompt onKeepEditing={keepEditing} onDiscard={onClose} />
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
                aria-keyshortcuts="Control+Enter Meta+Enter"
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
