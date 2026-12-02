import { useId, type Ref } from 'react'

/**
 * Inline "Discard unsaved changes?" confirmation shown in place of the form's
 * footer. It is an alertdialog so screen readers announce the question, and
 * it focuses the safe choice, Keep editing, when it appears.
 */
export function DiscardPrompt({
  onKeepEditing,
  onDiscard,
  keepEditingRef,
}: {
  onKeepEditing: () => void
  onDiscard: () => void
  /** The Keep editing button, so the form can bring focus back to the question. */
  keepEditingRef?: Ref<HTMLButtonElement>
}) {
  const questionId = useId()

  return (
    <div
      role="alertdialog"
      aria-labelledby={questionId}
      className="flex flex-wrap items-center justify-end gap-6"
    >
      <p id={questionId} className="mr-auto text-body-m text-neutral-1">
        Discard unsaved changes?
      </p>
      <button
        ref={keepEditingRef}
        type="button"
        autoFocus
        onClick={onKeepEditing}
        className="rounded-lg p-2 text-body-m text-neutral-1"
      >
        Keep editing
      </button>
      <button
        type="button"
        onClick={onDiscard}
        className="rounded-lg bg-primary-4 p-2 text-body-m text-neutral-1"
      >
        Discard
      </button>
    </div>
  )
}
