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
  if (origin === null || !URL.canParse(origin)) return false
  const { protocol, host: originHost } = new URL(origin)
  // The app is only ever served over http(s); other schemes are not a page of ours.
  if (protocol !== 'https:' && protocol !== 'http:') return false
  // Request.url is always absolute; prefer the raw Host header when present.
  const host = request.headers.get('host') ?? new URL(request.url).host
  // Parse Host with the Origin's scheme so both sides are normalized alike:
  // `TaskFlow.example` matches `taskflow.example`, and an explicit default
  // port (`taskflow.example:443`) matches the port-less Origin browsers send.
  const hostUrl = `${protocol}//${host}`
  if (!URL.canParse(hostUrl)) return false
  const parsedHost = new URL(hostUrl)
  // A Host that smuggles a path, credentials, query or fragment is not a plain authority.
  const { pathname, username, search, hash } = parsedHost
  if (pathname !== '/' || username || search || hash) return false
  return parsedHost.host === originHost
}
