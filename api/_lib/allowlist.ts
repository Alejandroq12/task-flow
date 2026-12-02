import { type DocumentNode, parse, print } from 'graphql'
// Every operation the app sends is compiled into this codegen output, so the
// allowlist tracks the client automatically: run `npm run codegen` after
// adding a query and the proxy accepts it, nothing else to keep in sync.
import * as generated from '../../src/graphql/generated/graphql.js'

// The app's largest document is a few hundred tokens; this caps parser work
// on hostile input long before it could become expensive.
const MAX_QUERY_TOKENS = 1_000

function isDocumentNode(value: unknown): value is DocumentNode {
  return typeof value === 'object' && value !== null && 'kind' in value && value.kind === 'Document'
}

const allowedQueries: ReadonlySet<string> = new Set(
  Object.values(generated)
    .filter(isDocumentNode)
    .map((document) => print(document)),
)

/**
 * True when `query` is, up to formatting, one of the app's own operations.
 *
 * This is what keeps the shared token from being an open relay: a caller can
 * only run the exact queries and mutations the UI itself runs (no
 * introspection, no aliased batches like `a: deleteTask(...) b: deleteTask(...)`,
 * no fields the UI never asks for).
 */
export function isAllowedQuery(query: string): boolean {
  let normalized: string
  try {
    normalized = print(parse(query, { maxTokens: MAX_QUERY_TOKENS, noLocation: true }))
  } catch {
    return false
  }
  return allowedQueries.has(normalized)
}
