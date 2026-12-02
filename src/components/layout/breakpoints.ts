/** Tailwind's `lg` breakpoint, where the sidebar becomes a static column. */
export const DESKTOP_MEDIA_QUERY = '(min-width: 64rem)'

/**
 * Whether the viewport is at or past the `lg` breakpoint. False where
 * `matchMedia` is unavailable (jsdom exposes it without implementing it), so
 * callers fall back to the mobile behaviour.
 */
export function isDesktopViewport(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(DESKTOP_MEDIA_QUERY).matches
}
