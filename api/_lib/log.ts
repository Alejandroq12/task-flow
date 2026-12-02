// Only the console methods `no-console` allows: anything worth logging from
// the proxy is either a refused request or a failure.
type LogLevel = 'warn' | 'error'

// Real cause chains are two or three links long (fetch failed → socket error).
// The cap keeps a cyclic chain (`a.cause = b; b.cause = a`) from recursing
// until the stack overflows inside the request that is being logged.
const MAX_CAUSE_DEPTH = 5

// An AggregateError carries one inner error per attempt; a handful says what
// went wrong without letting one log line grow with the number of attempts.
const MAX_AGGREGATED_ERRORS = 5

/** Error fields worth keeping; `JSON.stringify(error)` would print `{}`. */
function serializeError(error: unknown, depth = 0): unknown {
  if (!(error instanceof Error)) return error
  if (depth >= MAX_CAUSE_DEPTH) return { name: error.name, message: error.message }
  return {
    name: error.name,
    message: error.message,
    // Node's network errors say what went wrong in `code` (ECONNREFUSED,
    // ENOTFOUND, UND_ERR_CONNECT_TIMEOUT), often more precisely than `message`.
    ...('code' in error && typeof error.code === 'string' && { code: error.code }),
    ...(error.cause !== undefined && { cause: serializeError(error.cause, depth + 1) }),
    // Node's fetch tries every address a host resolves to and, when all fail,
    // reports an AggregateError whose own message is empty: the per-address
    // reasons (ECONNREFUSED on IPv6, ETIMEDOUT on IPv4...) live in `errors`.
    ...(error instanceof AggregateError && {
      errors: (error.errors as unknown[])
        .slice(0, MAX_AGGREGATED_ERRORS)
        .map((inner) => serializeError(inner, depth + 1)),
    }),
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
  const loggable = Object.fromEntries(
    Object.entries(fields).map(([key, value]) => [key, serializeError(value)] as const),
  )
  let line: string
  try {
    line = JSON.stringify({ level, event, source: 'graphql-proxy', ...loggable })
  } catch {
    // A field JSON cannot represent (a BigInt, a cyclic object thrown as an
    // error's cause) must not make logging a second failure inside the request
    // being logged: keep the event and say its details were lost.
    line = JSON.stringify({ level, event, source: 'graphql-proxy', unserializableFields: true })
  }
  if (level === 'error') console.error(line)
  else console.warn(line)
}
