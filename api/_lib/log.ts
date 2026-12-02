type LogLevel = 'info' | 'warn' | 'error'

/** Error fields worth keeping; `JSON.stringify(error)` would print `{}`. */
function serializeError(error: unknown): unknown {
  if (!(error instanceof Error)) return error
  return {
    name: error.name,
    message: error.message,
    ...(error.cause !== undefined && { cause: serializeError(error.cause) }),
  }
}

/**
 * Writes one JSON line per event, so Vercel's log search (and any drain) can
 * filter by `event`, `status` or `reason` instead of grepping free text.
 *
 * Never pass secrets or request payloads in `fields`: logs outlive requests
 * and are readable by everyone with access to the project.
 */
export function logEvent(
  level: LogLevel,
  event: string,
  fields: Record<string, unknown> = {},
): void {
  const entries = Object.entries(fields).map(([key, value]) => [key, serializeError(value)])
  console[level](
    JSON.stringify({ level, event, source: 'graphql-proxy', ...Object.fromEntries(entries) }),
  )
}
