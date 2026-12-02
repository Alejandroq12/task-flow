import { OperationTypeNode } from 'graphql'
import { type AllowedOperation, findAllowedOperation } from './allowlist.js'
import { graphqlError } from './graphql-error.js'
import { logEvent } from './log.js'
import { apiUrlProblem } from './loopback.js'
import { isSameOriginRequest } from './origin.js'
import { clientIp, type RateLimiter } from './rate-limit.js'
import { readBodyWithLimit } from './read-body.js'
import { type GraphqlRequestBody, parseGraphqlRequestBody } from './request-body.js'

// Upper bound for a single upstream round trip. Vercel would otherwise keep
// the function alive (and billed) until its own hard limit, and the client
// would see an opaque platform error instead of a GraphQL one. Kept below the
// function's 10 s `maxDuration`, pinned in vercel.json so a plan or fluid
// compute default cannot move it, so our timeout always fires first and the
// client still gets a GraphQL-shaped 502. Change both together.
const UPSTREAM_TIMEOUT_MS = 8_000

// The app's largest request (createTask/updateTask with a long name) is well
// under 2 KiB; anything far beyond that is not coming from the app.
const MAX_BODY_BYTES = 16 * 1024

// Vercel refuses function responses over 4.5 MB with its own non-GraphQL
// error page. Stop below that so the client gets a message it can show; the
// app's largest reply (every task on the board) is a small fraction of it.
const MAX_UPSTREAM_BYTES = 4 * 1024 * 1024

// Statuses whose responses cannot carry a body: `new Response(text, { status })`
// throws for them, so they must never reach the relay step.
const NULL_BODY_STATUSES = new Set([204, 205, 304])

export interface GraphqlProxyConfig {
  /** Absolute URL of the real GraphQL API. */
  apiUrl: string | undefined
  /** Bearer token attached server-side; never sent to the browser. */
  apiToken: string | undefined
  /**
   * Accept plaintext `http://` upstreams on a loopback host, for local mock
   * servers during development. Never enable it for a deployed proxy.
   */
  allowInsecureLocalhost?: boolean
  /**
   * Caps mutations per client IP. Queries are never limited: they are cheap
   * to repeat and the UI refetches them on focus and after every change.
   */
  mutationRateLimiter?: RateLimiter
}

/** The bare, lower-cased media type of a Content-Type header, without parameters. */
function mediaTypeOf(contentType: string | null): string {
  return (contentType ?? '').split(';')[0]?.trim().toLowerCase() ?? ''
}

/**
 * Fields every log line about `request` carries. Vercel stamps each request
 * with an `x-vercel-id`, also returned to the browser and shown in the
 * dashboard's request log, so a user's report can be traced to its log lines.
 */
function requestFields(request: Request): Record<string, string> {
  const requestId = request.headers.get('x-vercel-id')
  // Capped because elsewhere (the dev server) the header is caller-controlled.
  return requestId ? { requestId: requestId.slice(0, 128) } : {}
}

/**
 * A caller-controlled header value, cut short enough that a hostile client
 * cannot bloat the log line carrying it. `undefined` drops the field.
 */
function headerField(request: Request, name: string): string | undefined {
  return request.headers.get(name)?.slice(0, 256)
}

/**
 * Answers a request the proxy refuses, logging why. Server-side problems
 * (5xx) are errors someone must fix; client-side ones (4xx) are warnings,
 * since probes and stale tabs trigger them routinely.
 */
function reject(
  request: Request,
  status: number,
  reason: string,
  message: string,
  {
    headers,
    fields,
  }: {
    headers?: ConstructorParameters<typeof Headers>[0]
    /** Extra log context, such as the operation once the allowlist knows it. */
    fields?: Record<string, unknown>
  } = {},
): Response {
  logEvent(status >= 500 ? 'error' : 'warn', 'request_rejected', {
    ...requestFields(request),
    ...fields,
    reason,
    status,
  })
  return graphqlError(message, status, headers)
}

/**
 * Shown in the browser's network panel next to the request's total time, so
 * a slow call can be told apart: the API or the way there. Sent on failures
 * too, where it shows how long the proxy waited before giving up.
 */
function upstreamTiming(startedAt: number): Record<string, string> {
  return { 'server-timing': `upstream;dur=${String(Date.now() - startedAt)}` }
}

/**
 * Sends an already validated request to the real API and turns whatever comes
 * back (or fails to) into a response the client can parse.
 */
async function forwardToUpstream(
  request: Request,
  graphqlRequest: GraphqlRequestBody,
  operation: AllowedOperation,
  apiUrl: string,
  apiToken: string,
): Promise<Response> {
  const startedAt = Date.now()
  try {
    const upstream = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        // Ask for what the proxy relays. Without it fetch sends `*/*`, and a
        // GraphQL-over-HTTP server may pick `graphql-response+json`, which
        // changes the status codes of failed requests from what the client
        // was built against.
        accept: 'application/json',
        authorization: `Bearer ${apiToken}`,
      },
      // Re-serialize instead of relaying the raw text, so only the validated
      // fields (no `extensions`, no extra keys) ever reach the upstream API.
      // The query and operation name come from the allowlist rather than the
      // caller: upstream runs the app's own document byte for byte, and the
      // name can never disagree with it.
      body: JSON.stringify({
        query: operation.document,
        ...(graphqlRequest.variables && { variables: graphqlRequest.variables }),
        ...(operation.name !== undefined && { operationName: operation.name }),
      }),
      // API_URL must point at the API itself. A redirect means it is out of
      // date or misconfigured: following one turns the POST into a GET on
      // 301/302 (a baffling upstream error) or replays the token-bearing
      // request to a host nobody configured. Fail loudly instead.
      redirect: 'error',
      // Also stop when the browser goes away (tab closed, query cancelled):
      // nobody is left to read the answer, so don't keep the function busy.
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(UPSTREAM_TIMEOUT_MS)]),
    })
    // A gateway or CDN in front of the API can answer with an HTML error page;
    // relaying it would surface as a cryptic JSON parse error in the client.
    // A bodiless status is just as unusable, whatever its content type says.
    const { status } = upstream
    const upstreamType = upstream.headers.get('content-type') ?? ''
    // Plain JSON or a JSON-based type (`application/graphql-response+json`);
    // a substring match would also take look-alikes such as `text/jsonp`.
    const upstreamMediaType = mediaTypeOf(upstreamType)
    const isJson = upstreamMediaType === 'application/json' || upstreamMediaType.endsWith('+json')
    if (!isJson || NULL_BODY_STATUSES.has(status)) {
      logEvent('error', 'upstream_unexpected_response', {
        ...requestFields(request),
        operation: operation.name,
        status,
        contentType: upstreamType,
        durationMs: Date.now() - startedAt,
      })
      // The page is discarded; cancel it so undici can free the connection
      // instead of buffering a body nobody will read.
      await upstream.body?.cancel()
      return graphqlError(
        `The task API returned an unexpected response (HTTP ${String(status)}).`,
        502,
        upstreamTiming(startedAt),
      )
    }
    // Relayed as-is, but a rejected token, a throttled one or a failing API
    // needs someone to act, and nothing else would record it: the client only
    // shows a message. Every user shares the token, so a 429 locks out everyone.
    if (status === 401 || status === 403 || status === 429 || status >= 500) {
      logEvent('error', 'upstream_error_status', {
        ...requestFields(request),
        operation: operation.name,
        status,
        durationMs: Date.now() - startedAt,
      })
    }
    // Lenient decoding, as `upstream.text()` would: a stray invalid byte in a
    // trusted reply is not worth failing the request (and misreporting it as
    // an unreachable API) over.
    const text = await readBodyWithLimit(upstream, MAX_UPSTREAM_BYTES, { fatal: false })
    if (text === null) {
      logEvent('error', 'upstream_response_too_large', {
        ...requestFields(request),
        operation: operation.name,
        status,
        durationMs: Date.now() - startedAt,
      })
      return graphqlError(
        'The task API returned a response too large to relay.',
        502,
        upstreamTiming(startedAt),
      )
    }
    // When the API says how long to back off, keep that for the client.
    const retryAfter = upstream.headers.get('retry-after')
    return new Response(text, {
      status,
      headers: {
        'content-type': 'application/json',
        ...upstreamTiming(startedAt),
        // Task data is per-account and changes constantly: never let a CDN or
        // the browser cache serve a stale or someone else's response.
        'cache-control': 'no-store',
        ...(retryAfter !== null &&
          (status === 429 || status === 503) && {
            'retry-after': retryAfter,
          }),
      },
    })
  } catch (error) {
    if (request.signal.aborted) {
      // The client disconnected; that is not an upstream failure worth an alert.
      return graphqlError('The request was cancelled.', 499)
    }
    // Network, DNS, TLS, or timeout failure: there is no upstream response to
    // relay, so answer in GraphQL shape for the client to surface the message.
    const timedOut = error instanceof DOMException && error.name === 'TimeoutError'
    // The client only sees a generic message; keep the cause in the server logs.
    logEvent('error', 'upstream_failed', {
      ...requestFields(request),
      operation: operation.name,
      timedOut,
      durationMs: Date.now() - startedAt,
      error,
    })
    return graphqlError(
      timedOut
        ? 'The task API did not respond in time. Please try again.'
        : 'Could not reach the task API. Please try again.',
      502,
      upstreamTiming(startedAt),
    )
  }
}

/**
 * Forwards a GraphQL request to the real API with the Bearer token attached.
 *
 * Shared by the Vercel function and the Vite dev/preview servers, so every
 * environment applies the same guards, in order: POST only, valid server
 * config, same-origin caller, JSON content type, size cap, well-formed body,
 * the allowlist of the app's own operations, and finally the mutation rate
 * limit when one is configured.
 */
export async function proxyGraphqlRequest(
  request: Request,
  { apiUrl, apiToken, allowInsecureLocalhost = false, mutationRateLimiter }: GraphqlProxyConfig,
): Promise<Response> {
  // Vercel only routes POST to this handler, but the dev server passes every
  // method through, so check here to behave the same in both.
  if (request.method !== 'POST') {
    return reject(request, 405, 'method_not_allowed', 'Only POST is supported.', {
      headers: { allow: 'POST' },
      // GET from a link or crawler and OPTIONS from a cross-site preflight
      // call for different follow-ups.
      fields: { method: request.method.slice(0, 16) },
    })
  }
  // Empty strings count as missing: Vercel lets you save a variable with no value.
  // Messages name both places the variables live: .env.local for the dev
  // server, the Vercel project settings for the deployed function.
  if (!apiUrl || !apiToken) {
    return reject(
      request,
      500,
      'missing_config',
      'Missing API_URL / API_TOKEN — set them in .env.local or the Vercel project settings.',
    )
  }
  const urlProblem = apiUrlProblem(apiUrl, { allowInsecureLocalhost })
  if (urlProblem === 'invalid') {
    return reject(
      request,
      500,
      'invalid_api_url',
      'API_URL is not a valid absolute URL — check the server environment.',
    )
  }
  if (urlProblem === 'insecure') {
    return reject(
      request,
      500,
      'insecure_api_url',
      'API_URL must use https — the Bearer token must never travel over plaintext.',
    )
  }
  if (!isSameOriginRequest(request)) {
    return reject(request, 403, 'cross_origin', 'Cross-origin requests are not allowed.', {
      // Both sides of the comparison: a custom domain or a proxy in front that
      // rewrites Host shows up here as a mismatch on every request.
      fields: { origin: headerField(request, 'origin'), host: headerField(request, 'host') },
    })
  }
  // Forms and other "simple" cross-site requests cannot send application/json
  // without a CORS preflight, which this endpoint never grants.
  // Compare the bare media type: parameters such as `charset=utf-8` are fine,
  // but look-alikes such as `application/json-seq` are not JSON.
  if (mediaTypeOf(request.headers.get('content-type')) !== 'application/json') {
    return reject(request, 415, 'unsupported_media_type', 'Content-Type must be application/json.')
  }
  const declaredLength = Number(request.headers.get('content-length') ?? 0)
  if (declaredLength > MAX_BODY_BYTES) {
    return reject(request, 413, 'body_too_large', 'Request body is too large.')
  }
  // Content-Length can be absent (chunked encoding) or lie, so cap the real size too.
  let body: string | null
  try {
    body = await readBodyWithLimit(request, MAX_BODY_BYTES)
  } catch {
    // A browser that went away mid-upload is no more worth a warning here
    // than during the upstream call; nobody will read the answer either way.
    if (request.signal.aborted) return graphqlError('The request was cancelled.', 499)
    // The upload broke off midway (connection reset) or is not UTF-8 text;
    // answer in GraphQL shape rather than letting the platform turn it into a 500.
    return reject(request, 400, 'body_unreadable', 'Could not read the request body.')
  }
  if (body === null) {
    return reject(request, 413, 'body_too_large', 'Request body is too large.')
  }
  const graphqlRequest = parseGraphqlRequestBody(body)
  if (graphqlRequest === null) {
    return reject(
      request,
      400,
      'malformed_body',
      'Expected a JSON body of the form { query, variables }.',
    )
  }
  const operation = findAllowedOperation(graphqlRequest.query)
  if (operation === null) {
    return reject(
      request,
      403,
      'operation_not_allowed',
      // From the app itself this means its bundle is older than the server's
      // allowlist, which a reload fixes; say so, since the UI shows this text.
      'This request is not one the app supports. If the app was just updated, reload the page.',
      // The name the caller claims, unverified: after a deploy, a tab still
      // running the old bundle sends documents the new allowlist lacks, and
      // the name tells that apart from a probe.
      { fields: { claimedOperation: graphqlRequest.operationName?.slice(0, 128) } },
    )
  }
  if (operation.type === OperationTypeNode.MUTATION && mutationRateLimiter) {
    const { allowed, retryAfterSeconds, firstRefusal } = mutationRateLimiter.consume(
      clientIp(request),
    )
    if (!allowed) {
      const message = 'Too many changes in a short time. Please wait a moment and try again.'
      const headers = { 'retry-after': String(retryAfterSeconds) }
      // A client past the limit usually keeps retrying; one warning per window
      // says as much as a hundred, without burying everything else in the logs.
      if (firstRefusal === false) return graphqlError(message, 429, headers)
      return reject(request, 429, 'rate_limited', message, {
        headers,
        // Which mutation is being repeated tells a stuck UI loop from a script.
        fields: { operation: operation.name },
      })
    }
  }
  return forwardToUpstream(request, graphqlRequest, operation, apiUrl, apiToken)
}
