/**
 * Builds a response in GraphQL error shape (`{ errors: [{ message }] }`), so
 * graphql-request surfaces `message` to the UI instead of a parse failure.
 */
export function graphqlError(
  message: string,
  status: number,
  headers?: ConstructorParameters<typeof Headers>[0],
): Response {
  const responseHeaders = new Headers(headers)
  responseHeaders.set('cache-control', 'no-store')
  return Response.json({ errors: [{ message }] }, { status, headers: responseHeaders })
}
