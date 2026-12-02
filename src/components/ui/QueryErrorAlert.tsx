interface QueryErrorAlertProps {
  message: string
  onRetry: () => void
  /** Pass the query's `isFetching` so the button reflects a retry in flight. */
  retrying?: boolean
}

export function QueryErrorAlert({ message, onRetry, retrying = false }: QueryErrorAlertProps) {
  return (
    <div
      role="alert"
      className="flex flex-col items-start gap-4 rounded-lg bg-primary-4/10 p-4 text-body-m text-primary-4"
    >
      <p>{message}</p>
      {/* aria-disabled rather than disabled: disabling the focused button would
          drop focus to <body>, and a keyboard user retrying again after another
          failure would have to find their way back. */}
      <button
        type="button"
        aria-disabled={retrying}
        onClick={() => {
          if (!retrying) onRetry()
        }}
        className="rounded bg-primary-4 px-4 py-1 font-semibold text-neutral-1 aria-disabled:opacity-60"
      >
        {retrying ? 'Retrying…' : 'Try again'}
      </button>
    </div>
  )
}
