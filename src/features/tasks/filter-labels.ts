import { TAG_META } from '@/features/tasks/task-display'
import type { TaskTag } from '@/graphql/generated/graphql'

/**
 * Due-date chip label for a YYYY-MM-DD day, e.g. "Aug. 6 2026". Only months
 * that are actually shortened get a dot, so May reads "May 1 2026".
 */
export function dueChipLabel(day: string): string {
  // Midday keeps the calendar day intact in every time zone.
  const date = new Date(`${day}T12:00:00`)
  const short = date.toLocaleDateString('en-US', { month: 'short' })
  const long = date.toLocaleDateString('en-US', { month: 'long' })
  const month = short === long ? short : `${short}.`
  return `${month} ${String(date.getDate())} ${String(date.getFullYear())}`
}

/** Most tag names the tags chip spells out before it switches to a count. */
const MAX_NAMED_TAGS = 2

/**
 * Tags chip label: "Tags" when none are picked, the tag names for one or two
 * (e.g. "IOS, REACT"), and a count beyond that ("3 tags"). Chips never wrap,
 * so listing all five tags would push the chip wider than a phone screen; the
 * open panel still marks every picked tag.
 */
export function tagsChipLabel(tags: readonly TaskTag[]): string {
  if (tags.length === 0) return 'Tags'
  if (tags.length > MAX_NAMED_TAGS) return `${String(tags.length)} tags`
  return tags.map((tag) => TAG_META[tag].label).join(', ')
}

/**
 * Owner chip label for the filtered user id: "Owner" when unset, otherwise the
 * user's name. Until users arrive it reads "Loading…" (not "Owner: Owner"), and
 * an id that matches nobody, or that cannot be checked because users failed
 * to load, reads "Unknown owner".
 */
export function ownerChipLabel(
  owner: string | null,
  users: readonly { id: string; fullName: string }[] | undefined,
  failed: boolean,
): string {
  if (owner === null) return 'Owner'
  const name = users?.find((user) => user.id === owner)?.fullName
  if (name !== undefined) return name
  return users === undefined && !failed ? 'Loading…' : 'Unknown owner'
}
