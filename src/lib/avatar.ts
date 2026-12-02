/**
 * The retired DiceBear v4 host. Its URLs may carry a query string of
 * v4-only options, which the v9 API does not understand, so it is dropped.
 */
const LEGACY_DICEBEAR = /^https:\/\/avatars\.dicebear\.com\/api\/([^/]+)\/([^?#]+)\.svg(?:[?#].*)?$/

/**
 * Returns a loadable URL for a user's avatar, or `undefined` when there is
 * none, so callers can fall back with `avatarSrc(...) ?? placeholder`.
 *
 * The API still hands out avatars on the shut-down `avatars.dicebear.com`
 * host; those are rewritten to the equivalent v9 URL with the same style and
 * seed. Every other URL is returned unchanged.
 */
export const avatarSrc = (avatar: string | null | undefined): string | undefined => {
  // A blank URL is not nullish, so `avatarSrc(...) ?? fallback` would keep it
  // and render a broken <img src="">. Treat it like a missing avatar. Stray
  // whitespace around a URL would also stop the legacy pattern matching.
  const url = avatar?.trim()
  if (!url) return undefined
  return url.replace(LEGACY_DICEBEAR, 'https://api.dicebear.com/9.x/$1/svg?seed=$2')
}
