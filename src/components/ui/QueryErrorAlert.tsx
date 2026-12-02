import { useLayoutEffect, useRef } from 'react'
import { ALERT_ACTION_CLASS, ALERT_PANEL_CLASS } from '@/components/ui/alert-styles'
import { focusableAncestor } from '@/components/ui/focus-fallback'

interface QueryErrorAlertProps {
  message: string
  onRetry: () => void
  /** Pass the query's `isFetching` so the button reflects a retry in flight. */
  retrying?: boolean
}

export function QueryErrorAlert({ message, onRetry, retrying = false }: QueryErrorAlertProps) {
  const buttonRef = useRef<HTMLButtonElement>(null)
  // A retry that works replaces the alert with the content, taking the focused
  // button with it. A layout cleanup runs while the button is still in the
  // DOM, so focus can go to the region around it rather than to <body>.
  useLayoutEffect(() => {
    const button = buttonRef.current
    return () => {
      if (button !== null && button === document.activeElement) {
        focusableAncestor(button)?.focus({ preventScroll: true })
      }
    }
  }, [])

  return (
    <div role="alert" className={ALERT_PANEL_CLASS}>
      <p>{message}</p>
      {/* aria-disabled rather than disabled: disabling the focused button would
          drop focus to <body>, and a keyboard user retrying again after another
          failure would have to find their way back. */}
      <button
        ref={buttonRef}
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
