/**
 * Loopback hostnames, as `URL#hostname` spells them (IPv6 keeps its brackets).
 *
 * The one place that decides when plaintext `http://` is tolerable for an
 * upstream carrying the Bearer token: the proxy, the Vite config and the
 * codegen config all import it. Keep this module dependency-free, since
 * codegen loads it before the generated client exists.
 */
export function isLocalhost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]'
}

/** Why an API_URL cannot be trusted with the token (see {@link apiUrlProblem}). */
export type ApiUrlProblem = 'invalid' | 'insecure'

/**
 * Checks an API_URL before the Bearer token is sent to it. Returns `null`
 * when it is usable: an absolute `https://` URL, or plain `http://` on a
 * loopback host when `allowInsecureLocalhost` is set, for local mock servers.
 *
 * Each caller words its own message (where to fix the value differs between
 * the dev server, codegen and the deployed function); the rule is shared.
 */
export function apiUrlProblem(
  apiUrl: string,
  { allowInsecureLocalhost }: { allowInsecureLocalhost: boolean },
): ApiUrlProblem | null {
  if (!URL.canParse(apiUrl)) return 'invalid'
  const { protocol, hostname } = new URL(apiUrl)
  if (protocol === 'https:') return null
  return protocol === 'http:' && allowInsecureLocalhost && isLocalhost(hostname)
    ? null
    : 'insecure'
}
