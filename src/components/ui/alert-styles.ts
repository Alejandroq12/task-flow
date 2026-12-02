/**
 * Classes shared by the app's inline error panels (QueryErrorAlert and the
 * ErrorBoundary fallback), so the two cannot drift apart.
 */

/**
 * The panel: message on top, actions below. The text is primary-1, not the
 * primary-4 of the tint: on the tinted page primary-4 reaches only about 3.6:1
 * (dark) and 2.9:1 (light), while primary-1 clears 4.5:1 in both themes.
 * Forced-colors mode drops the tint; the transparent outline then shows in
 * the system text colour and keeps the panel's edge.
 */
export const ALERT_PANEL_CLASS =
  'flex flex-col items-start gap-4 rounded-lg bg-primary-4/10 p-4 text-body-m text-primary-1 outline outline-transparent'

/** The panel's main action, e.g. Try again. */
export const ALERT_ACTION_CLASS = 'rounded bg-primary-4 px-4 py-1 font-semibold text-neutral-1'
