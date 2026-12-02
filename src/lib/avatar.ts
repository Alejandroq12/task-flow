/**
 * The retired DiceBear v4 host. Its URLs may carry a query string of
 * v4-only options, which the v9 API does not understand, so it is dropped.
 * Plain-http links are matched too: the CSP (vercel.json) only loads https
 * images, so leaving one as-is would never load either.
 */
const LEGACY_DICEBEAR =
  /^https?:\/\/avatars\.dicebear\.com\/api\/([^/]+)\/([^?#]+)\.svg(?:[?#].*)?$/

/**
 * Returns a loadable URL for a user's avatar, or `undefined` when there is
 * none, so callers can fall back with `avatarSrc(...) ?? placeholder`.
 *
 * The API still hands out avatars on the shut-down `avatars.dicebear.com`
 * host; those are rewritten to the equivalent v9 URL with the same style and
 * seed (always over https). Every other URL is returned unchanged.
 */
export const avatarSrc = (avatar: string | null | undefined): string | undefined => {
  // A blank URL is not nullish, so `avatarSrc(...) ?? fallback` would keep it
  // and render a broken <img src="">. Treat it like a missing avatar. Stray
  // whitespace around a URL would also stop the legacy pattern matching.
  const url = avatar?.trim()
  if (!url) return undefined
  // The seed moves from a path segment into a query value, where `+` and `&`
  // mean something else, so it is decoded and re-encoded for its new place.
  return url.replace(LEGACY_DICEBEAR, (_legacy, style: string, seed: string) => {
    const encodedSeed = encodeURIComponent(decodePathSegment(seed))
    return `https://api.dicebear.com/9.x/${style}/svg?seed=${encodedSeed}`
  })
}

function decodePathSegment(segment: string): string {
  try {
    return decodeURIComponent(segment)
  } catch {
    // A stray `%` that is not an escape: take the segment literally.
    return segment
  }
}
