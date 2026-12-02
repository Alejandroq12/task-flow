/// <reference types="vitest/config" />
import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { isLocalhost } from './api/_lib/loopback.ts'
import { proxyGraphqlRequest, type GraphqlProxyConfig } from './api/_lib/proxy.ts'
import { toNodeMiddleware } from './api/_lib/node-middleware.ts'

/**
 * Serves `/graphql` with the same guarded handler as the Vercel function
 * (`api/graphql.ts`), so dev and preview enforce the same origin check,
 * operation allowlist and size limits as production.
 */
function graphqlProxy(config: GraphqlProxyConfig): Plugin {
  const proxy = toNodeMiddleware((request) => proxyGraphqlRequest(request, config))
  // Connect matches `/graphql` as a path prefix and strips it from req.url, so
  // `/graphql/anything` would reach the proxy too. Vercel only rewrites the
  // exact path; let anything deeper fall through to Vite like it does there.
  const middleware: typeof proxy = (req, res, next) => {
    const rest = (req.url ?? '/').split('?')[0]
    if (rest !== '/' && rest !== '') {
      next()
      return
    }
    proxy(req, res, next)
  }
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

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '')

  const apiUrl = env.API_URL
  const apiToken = env.API_TOKEN

  if (command === 'serve' && mode !== 'test') {
    if (!apiUrl || !apiToken) {
      throw new Error(
        'Missing API_URL / API_TOKEN — copy .env.example to .env.local and add your token (see README).',
      )
    }
    if (!URL.canParse(apiUrl)) {
      throw new Error(`API_URL is not a valid absolute URL (got "${apiUrl}") — check .env.local.`)
    }
    // The proxy forwards the Authorization header; plaintext http would send
    // the token in cleartext. localhost is exempt for local mock servers.
    const { protocol, hostname } = new URL(apiUrl)
    if (protocol !== 'https:' && !isLocalhost(hostname)) {
      throw new Error(
        `API_URL must use https (got ${protocol}//) — the Bearer token must never travel over plaintext http.`,
      )
    }
  }
  return {
    plugins: [
      react(),
      tailwindcss(),
      graphqlProxy({ apiUrl, apiToken, allowInsecureLocalhost: true }),
    ],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      // api/ tests opt into the node environment with a @vitest-environment docblock.
      include: ['src/**/*.test.{ts,tsx}', 'api/**/*.test.ts'],
    },
  }
})
