import { useId } from 'react'
import { useDialogFocus } from '@/components/ui/use-dialog-focus'
import { GO_TO_SHORTCUTS } from '@/components/layout/use-go-to-shortcuts'

/** Every page-wide key the app responds to, in the order the dialog lists them. */
const SHORTCUTS: { key: string; description: string }[] = [
  { key: '/', description: 'Focus search' },
  { key: 'N', description: 'Add a task (Dashboard and My Task)' },
  ...GO_TO_SHORTCUTS.map(({ key, page }) => ({
    key: `G ${key.toUpperCase()}`,
    description: `Go to ${page}`,
  })),
  { key: '?', description: 'Show keyboard shortcuts' },
  { key: 'Esc', description: 'Close a dialog, menu or panel' },
]

/** Modal list of the app's keyboard shortcuts, opened with `?`. */
export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  const { containerRef, trapFocus } = useDialogFocus(onClose)
  const headingId = useId()

  return (
    <div
      ref={containerRef}
      onKeyDown={trapFocus}
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <button
        type="button"
        aria-label="Close dialog"
        tabIndex={-1}
        onClick={onClose}
        className="absolute inset-0 bg-neutral-5/75"
      />
      {/* Scrolls inside the viewport on short screens (a phone held
          sideways), so the Close button never ends up out of reach. */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        className="relative flex max-h-full w-90 max-w-full flex-col gap-6 overflow-y-auto rounded-lg bg-neutral-3 p-6 shadow-depth-4"
      >
        <h2 id={headingId} className="text-body-xl font-semibold text-neutral-1">
          Keyboard shortcuts
        </h2>
        <dl className="flex flex-col gap-3">
          {SHORTCUTS.map(({ key, description }) => (
            <div key={key} className="flex items-center justify-between gap-4">
              <dt>
                <kbd className="inline-flex min-w-8 justify-center rounded border border-neutral-2 bg-neutral-4 px-2 text-body-m font-semibold text-neutral-1">
                  {key}
                </kbd>
              </dt>
              <dd className="text-right text-body-m text-neutral-1">{description}</dd>
            </div>
          ))}
        </dl>
        <p className="text-body-s text-neutral-1">
          For two-key shortcuts such as G D, press the keys one after the other.
        </p>
        <div className="flex justify-end">
          <button
            autoFocus
            type="button"
            onClick={onClose}
            className="rounded-full px-4 py-2 text-body-s leading-5 font-bold text-neutral-1"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
