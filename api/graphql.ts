import { proxyGraphqlRequest } from './_lib/proxy.js'
import { createFixedWindowLimiter } from './_lib/rate-limit.js'

// Module scope, so counters survive across requests a warm instance serves.
// 30 mutations per IP per minute is far beyond what a person working the
// board produces (each create, edit or delete is one, and each needs a form or
// a confirmation), yet stops a script from flooding the shared account.
// Best-effort only: each instance counts separately and a cold start resets
// the counts. Several people behind one NAT share a budget.
const mutationRateLimiter = createFixedWindowLimiter({ limit: 30, windowMs: 60_000 })

/** Vercel serverless entry point; `vercel.json` rewrites `/graphql` here. */
export function POST(request: Request): Promise<Response> {
  return proxyGraphqlRequest(request, {
    apiUrl: process.env.API_URL,
    apiToken: process.env.API_TOKEN,
    mutationRateLimiter,
  })
}
