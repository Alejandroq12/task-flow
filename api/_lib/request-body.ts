/**
 * The only fields of a GraphQL-over-HTTP request the proxy reads. Of these,
 * only `variables` is forwarded as sent: `query` is matched against the
 * allowlist and replaced by the app's own document, and `operationName` is
 * validated but then taken from that document too.
 */
export interface GraphqlRequestBody {
  query: string
  variables?: Record<string, unknown>
  operationName?: string
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Parses and validates a GraphQL request body. Returns `null` for anything
 * that is not a single `{ query, variables?, operationName? }` object —
 * including batched arrays, which the app never sends.
 */
export function parseGraphqlRequestBody(text: string): GraphqlRequestBody | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return null
  }
  if (!isPlainObject(parsed)) return null
  const { query, variables, operationName } = parsed
  if (typeof query !== 'string') return null
  if (variables !== undefined && variables !== null && !isPlainObject(variables)) return null
  if (operationName !== undefined && operationName !== null && typeof operationName !== 'string') {
    return null
  }
  return {
    query,
    ...(isPlainObject(variables) && { variables }),
    ...(typeof operationName === 'string' && { operationName }),
  }
}
