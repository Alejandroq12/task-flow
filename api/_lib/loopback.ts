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
