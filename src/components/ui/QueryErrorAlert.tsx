import { ALERT_ACTION_CLASS, ALERT_PANEL_CLASS } from '@/components/ui/alert-styles'

interface QueryErrorAlertProps {
  message: string
  onRetry: () => void
  /** Pass the query's `isFetching` so the button reflects a retry in flight. */
  retrying?: boolean
}

export function QueryErrorAlert({ message, onRetry, retrying = false }: QueryErrorAlertProps) {
  return (
    <div role="alert" className={ALERT_PANEL_CLASS}>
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
        className={`${ALERT_ACTION_CLASS} aria-disabled:opacity-60`}
      >
        {retrying ? 'Retrying…' : 'Try again'}
      </button>
    </div>
  )
}
