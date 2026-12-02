/**
 * True when the request comes from a page served by this same host.
 *
 * Browsers attach `Origin` to every POST, so the app's own requests always
 * carry one matching the `Host` they were sent to; a page on another site
 * cannot forge it. Requests without `Origin` (curl, scripts) are rejected too.
 * This stops cross-site abuse from browsers, not a determined script author;
 * the operation allowlist bounds what such a caller can do.
 */
export function isSameOriginRequest(request: Request): boolean {
  const origin = request.headers.get('origin')
  // Request.url is always absolute; prefer the raw Host header when present.
  const host = request.headers.get('host') ?? new URL(request.url).host
  if (origin === null || !URL.canParse(origin)) return false
  return new URL(origin).host === host
}
