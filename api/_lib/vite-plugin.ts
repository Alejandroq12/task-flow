import type { Plugin } from 'vite'
import { toNodeMiddleware } from './node-middleware.js'
import { type GraphqlProxyConfig, proxyGraphqlRequest } from './proxy.js'

/**
 * Connect middleware for the `/graphql` mount of the Vite dev and preview
 * servers, running the same guarded handler as the Vercel function.
 *
 * Connect matches a mount as a path prefix and strips it from `req.url`, so
 * `/graphql/anything` would reach the proxy too. Vercel only rewrites the
 * exact path; anything deeper falls through to Vite, as it does there.
 */
export function graphqlProxyMiddleware(config: GraphqlProxyConfig) {
  const proxy = toNodeMiddleware((request) => proxyGraphqlRequest(request, config))
  const middleware: typeof proxy = (req, res, next) => {
    const rest = (req.url ?? '/').split('?')[0]
    if (rest !== '/' && rest !== '') {
      next()
      return
    }
    proxy(req, res, next)
  }
  return middleware
}

/**
 * Serves `/graphql` with the same guarded handler as the Vercel function
 * (`api/graphql.ts`), so dev and preview enforce the same origin check,
 * operation allowlist and size limits as production.
 */
export function graphqlProxy(config: GraphqlProxyConfig): Plugin {
  const middleware = graphqlProxyMiddleware(config)
  return {
    name: 'task-flow:graphql-proxy',
    configureServer(server) {
      server.middlewares.use('/graphql', middleware)
    },
    configurePreviewServer(server) {
      server.middlewares.use('/graphql', middleware)
    },
  }
}
