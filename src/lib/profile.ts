import { queryOptions, useQuery } from '@tanstack/react-query'
import { graphql } from '@/graphql/generated'
import { graphqlClient } from '@/lib/graphql-client'

/**
 * The profile only changes outside this app, so it is refetched far less
 * eagerly than the task board (which uses the 30 s default).
 */
const PROFILE_STALE_TIME_MS = 5 * 60_000

export const ProfileDocument = graphql(`
  query Profile {
    profile {
      id
      fullName
      email
      type
      avatar
      createdAt
      updatedAt
    }
  }
`)

/**
 * The signed-in user's profile. Exported as options (not just a hook) so the
 * same key and fetcher can be reused to prefetch, read or invalidate it.
 */
export const profileQueryOptions = queryOptions({
  queryKey: ['profile'],
  queryFn: () => graphqlClient.request(ProfileDocument),
  staleTime: PROFILE_STALE_TIME_MS,
})

/** Reads the signed-in user's profile; shared by the header, My Task and Settings. */
export function useProfile() {
  return useQuery(profileQueryOptions)
}
