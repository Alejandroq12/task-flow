// Upper bound for a single upstream round trip. Vercel would otherwise keep
// the function alive (and billed) until its own hard limit, and the client
// would see an opaque platform error instead of a GraphQL one.
const UPSTREAM_TIMEOUT_MS = 10_000

export async function POST(request: Request): Promise<Response> {
  const apiUrl = process.env.API_URL
  const apiToken = process.env.API_TOKEN
  if (apiUrl === undefined || apiToken === undefined) {
    return Response.json(
      {
        errors: [
          { message: 'Missing API_URL / API_TOKEN — set them in the Vercel project environment.' },
        ],
      },
      { status: 500 },
    )
  }
  if (new URL(apiUrl).protocol !== 'https:') {
    return Response.json(
      {
        errors: [
          {
            message: 'API_URL must use https — the Bearer token must never travel over plaintext.',
          },
        ],
      },
      { status: 500 },
    )
  }
  const body = await request.text()
  try {
    const upstream = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${apiToken}`,
      },
      body,
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    })
    return new Response(await upstream.text(), {
      status: upstream.status,
      headers: { 'content-type': 'application/json' },
    })
  } catch (error) {
    // Network, DNS, TLS, or timeout failure: there is no upstream response to
    // relay, so answer in GraphQL shape for the client to surface the message.
    const timedOut = error instanceof DOMException && error.name === 'TimeoutError'
    return Response.json(
      {
        errors: [
          {
            message: timedOut
              ? 'The task API did not respond in time. Please try again.'
              : 'Could not reach the task API. Please try again.',
          },
        ],
      },
      { status: 502 },
    )
  }
}
