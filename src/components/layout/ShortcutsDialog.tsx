import { Fragment, useId } from 'react'
import { useDialogFocus } from '@/components/ui/use-dialog-focus'
import { GO_TO_SHORTCUTS } from '@/components/layout/use-go-to-shortcuts'

/**
 * Every page-wide shortcut, in the order the dialog lists them. `keys` holds
 * one key, or the keys of a sequence pressed one after the other.
 */
const SHORTCUTS: { keys: readonly string[]; description: string }[] = [
  { keys: ['/'], description: 'Focus search' },
  { keys: ['N'], description: 'Add a task (Dashboard and My Task)' },
  ...GO_TO_SHORTCUTS.map(({ key, page }) => ({
    keys: ['G', key.toUpperCase()],
    description: `Go to ${page}`,
  })),
  { keys: ['?'], description: 'Show or hide keyboard shortcuts' },
  // Handled by the Toaster; listed here so it is discoverable at all.
  { keys: ['F8'], description: 'Focus the newest toast' },
  { keys: ['Esc'], description: 'Close a dialog, menu or panel' },
]

/** Modal list of the app's keyboard shortcuts, opened with `?`. */
export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  const { containerRef, trapFocus } = useDialogFocus(onClose)
  const headingId = useId()

  return (
    <div
      ref={containerRef}
      onKeyDown={(event) => {
        // The key that opened the dialog closes it again, as a toggle. Held
        // down, it would open and close on every repeat, so repeats are skipped.
        if (
          event.key === '?' &&
          !event.repeat &&
          !event.ctrlKey &&
          !event.metaKey &&
          !event.altKey
        ) {
          event.preventDefault()
          onClose()
          return
        }
        trapFocus(event)
      }}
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
          {SHORTCUTS.map(({ keys, description }) => (
            <div key={keys.join(' ')} className="flex items-center justify-between gap-4">
              {/* A keycap per key, with "then" between the keys of a sequence,
                  so G then D does not read as one key or a chord. */}
              <dt className="flex shrink-0 items-center gap-1.5">
                {keys.map((key, index) => (
                  // Static list: the position identifies each key.
                  <Fragment key={index}>
                    {/* The spaces leave flex layout alone but keep the text
                        "G then D" rather than "GthenD" for assistive tech. */}
                    {index > 0 && (
                      <>
                        {' '}
                        <span className="text-body-s text-neutral-1">then</span>{' '}
                      </>
                    )}
                    <kbd className="inline-flex min-w-8 justify-center rounded border border-neutral-2 bg-neutral-4 px-2 text-body-m font-semibold text-neutral-1">
                      {key}
                    </kbd>
                  </Fragment>
                ))}
              </dt>
              <dd className="text-right text-body-m text-neutral-1">{description}</dd>
            </div>
          ))}
        </dl>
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
