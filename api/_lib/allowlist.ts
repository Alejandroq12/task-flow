import { type DocumentNode, Kind, type OperationTypeNode, parse, print } from 'graphql'
// Every operation the app sends is compiled into this codegen output, so the
// allowlist tracks the client automatically: run `npm run codegen` after
// adding a query and the proxy accepts it, nothing else to keep in sync.
import * as generated from '../../src/graphql/generated/graphql.js'

// The app's largest document is a few hundred tokens; this caps parser work
// on hostile input long before it could become expensive.
const MAX_QUERY_TOKENS = 1_000

/** What the proxy knows about an allowlisted operation. */
export interface AllowedOperation {
  type: OperationTypeNode
  name: string | undefined
  /** The app's own printed document, which is what the proxy forwards. */
  document: string
}

function isDocumentNode(value: unknown): value is DocumentNode {
  return typeof value === 'object' && value !== null && 'kind' in value && value.kind === 'Document'
}

function describeOperation(document: DocumentNode): AllowedOperation | null {
  for (const definition of document.definitions) {
    if (definition.kind === Kind.OPERATION_DEFINITION) {
      return {
        type: definition.operation,
        name: definition.name?.value,
        document: print(document),
      }
    }
  }
  return null
}

// Keyed by the printed document. Codegen also exports fragment-only documents
// (`TaskFieldsFragmentDoc`); they are not executable, so they are left out.
const allowedOperations: ReadonlyMap<string, AllowedOperation> = new Map(
  Object.values(generated)
    .filter(isDocumentNode)
    .flatMap((document) => {
      const operation = describeOperation(document)
      return operation ? [[operation.document, operation] as const] : []
    }),
)

/**
 * Returns the app operation `query` is, up to formatting, or `null` when it
 * is not one of them.
 *
 * This is what keeps the shared token from being an open relay: a caller can
 * only run the exact queries and mutations the UI itself runs (no
 * introspection, no aliased batches like `a: deleteTask(...) b: deleteTask(...)`,
 * no fields the UI never asks for).
 */
export function findAllowedOperation(query: string): AllowedOperation | null {
  let normalized: string
  try {
    normalized = print(parse(query, { maxTokens: MAX_QUERY_TOKENS, noLocation: true }))
  } catch {
    return null
  }
  return allowedOperations.get(normalized) ?? null
}
