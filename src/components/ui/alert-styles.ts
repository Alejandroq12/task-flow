/**
 * Classes shared by the app's inline error panels (QueryErrorAlert and the
 * ErrorBoundary fallback), so the two cannot drift apart.
 */

/** The panel: message on top, actions below. */
export const ALERT_PANEL_CLASS =
  'flex flex-col items-start gap-4 rounded-lg bg-primary-4/10 p-4 text-body-m text-primary-4'

/** The panel's main action, e.g. Try again. */
export const ALERT_ACTION_CLASS = 'rounded bg-primary-4 px-4 py-1 font-semibold text-neutral-1'
