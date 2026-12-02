import type { TaskFormField, TaskFormIssue } from '@/features/tasks/task-form-values'

/**
 * The form's single alert: the validation issues when there are any to show,
 * otherwise the save error. Each issue carries the id its field's
 * aria-describedby points at, from `messageId`.
 */
export function TaskFormAlert({
  issues,
  errorMessage,
  messageId,
}: {
  /** Issues to list; empty to show `errorMessage` instead. */
  issues: TaskFormIssue[]
  errorMessage: string
  messageId: (field: TaskFormField) => string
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
              {issue.message}
            </li>
          ))}
        </ul>
      ) : (
        errorMessage
      )}
    </div>
  )
}
