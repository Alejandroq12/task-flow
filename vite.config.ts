/// <reference types="vitest/config" />
import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { isLocalhost } from './api/_lib/loopback.ts'
import { graphqlProxy } from './api/_lib/vite-plugin.ts'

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
