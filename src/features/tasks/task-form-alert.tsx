import type { TaskFormField, TaskFormIssue } from '@/features/tasks/task-form-values'

/**
 * The form's single alert: the validation issues when there are any to show,
 * otherwise the save error. Each issue carries the id its field's
 * aria-describedby points at, from `messageId`, and is a button that takes
 * the user to that field, as in an error summary.
 */
export function TaskFormAlert({
  issues,
  errorMessage,
  messageId,
  onSelectIssue,
}: {
  /** Issues to list; empty to show `errorMessage` instead. */
  issues: TaskFormIssue[]
  errorMessage: string
  messageId: (field: TaskFormField) => string
  /** Called when an issue is chosen, to move focus to its field. */
  onSelectIssue: (field: TaskFormField) => void
}) {
  return (
    <div
      role="alert"
      className="w-full rounded bg-primary-4/10 px-4 py-2 text-body-m text-primary-4"
    >
      {issues.length > 0 ? (
        <ul className="space-y-1">
          {issues.map((issue) => (
            <li key={issue.field} id={messageId(issue.field)}>
              <button
                type="button"
                onClick={() => {
                  onSelectIssue(issue.field)
                }}
                className="text-left underline underline-offset-2 hover:no-underline"
              >
                {issue.message}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        errorMessage
      )}
    </div>
  )
}
