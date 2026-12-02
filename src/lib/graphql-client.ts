import { GraphQLClient } from 'graphql-request'

/**
 * Shared client for every query and mutation.
 *
 * It talks to the same-origin `/graphql` path, never to the real API: the
 * Vite dev server (`api/_lib/vite-plugin.ts`) and the Vercel function (`api/graphql.ts`)
 * attach the token server-side and only accept the app's own codegen
 * operations. New documents therefore need `npm run codegen` before the
 * proxy will forward them. The deployed proxy also caps mutations per client
 * (see `api/graphql.ts`) and answers a burst past it with a GraphQL-shaped 429.
 */
export const graphqlClient = new GraphQLClient(
  new URL('/graphql', window.location.origin).toString(),
)
