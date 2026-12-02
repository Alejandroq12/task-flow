import { queryOptions, useQuery } from '@tanstack/react-query'
import { graphql } from '@/graphql/generated'
import { graphqlClient } from '@/lib/graphql-client'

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
})

/** Reads the signed-in user's profile; shared by the header, My Task and Settings. */
export function useProfile() {
  return useQuery(profileQueryOptions)
}
