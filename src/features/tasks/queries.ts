import { queryOptions, type QueryClient } from '@tanstack/react-query'
import { ClientError } from 'graphql-request'
import { graphql } from '@/graphql/generated'
import { graphqlClient } from '@/lib/graphql-client'
import type { FilterTaskInput, TasksQuery } from '@/graphql/generated/graphql'

/**
 * Query keys for task lists. Invalidate `taskKeys.all` after any task mutation
 * so every filtered list refetches.
 */
export const taskKeys = {
  all: ['tasks'] as const,
  list: (input: FilterTaskInput) => [...taskKeys.all, input] as const,
}

export const TasksDocument = graphql(`
  query Tasks($input: FilterTaskInput!) {
    tasks(input: $input) {
      id
      name
      dueDate
      pointEstimate
      position
      createdAt
      status
      tags
      creator {
        id
      }
      assignee {
        id
        fullName
        avatar
      }
    }
  }
`)

/** Query options for one filtered task list, resolving to the matching tasks. */
export function tasksQueryOptions(input: FilterTaskInput) {
  const { ownerId } = input
  return queryOptions({
    queryKey: taskKeys.list(input),
    // Pass the signal so a request superseded by a newer search is aborted.
    queryFn: ({ signal }) =>
      graphqlClient.request({ document: TasksDocument, variables: { input }, signal }),
    // The API accepts ownerId but ignores it, so the owner filter is applied here.
    select: ({ tasks }) =>
      ownerId === undefined || ownerId === null
        ? tasks
        : tasks.filter((task) => task.creator.id === ownerId),
  })
}

/**
 * What to suggest after a load failed for good (retries included), appended
 * to the page's error. Like the save hint, only a request that got no answer
 * points at the connection, and a 403 (the proxy refusing a query its
 * allowlist lacks, i.e. a tab older than the deployed app) asks for a reload,
 * since trying again from the same tab would be refused the same way.
 */
export function loadErrorHint(error: Error | null): string {
  if (!(error instanceof ClientError)) return 'Check your connection and try again.'
  return error.response.status === 403
    ? 'The app may be out of date. Reload the page to continue.'
    : 'The server could not answer. Try again in a moment.'
}

/**
 * Applies `update` to the tasks of every cached task list, so a mutation's
 * result shows on the board at once instead of after the refetch lands.
 * Lists not loaded yet are left alone.
 */
export function updateCachedTasks(
  queryClient: QueryClient,
  update: (tasks: TasksQuery['tasks']) => TasksQuery['tasks'],
): void {
  queryClient.setQueriesData<TasksQuery>({ queryKey: taskKeys.all }, (old) =>
    old === undefined ? old : { tasks: update(old.tasks) },
  )
}

type CachedTask = TasksQuery['tasks'][number]

/**
 * Merges `fields` into task `id` in every cached list and returns the values
 * they replaced, so passing the result back in undoes the change. Returns an
 * empty object when no loaded list holds the task.
 */
export function patchCachedTask(
  queryClient: QueryClient,
  id: string,
  fields: Partial<CachedTask>,
): Partial<CachedTask> {
  let replaced: Partial<CachedTask> | undefined
  updateCachedTasks(queryClient, (tasks) =>
    tasks.map((task) => {
      if (task.id !== id) return task
      replaced ??= Object.fromEntries(
        Object.keys(fields).map((key) => [key, task[key as keyof CachedTask]]),
      ) as Partial<CachedTask>
      return { ...task, ...fields }
    }),
  )
  return replaced ?? {}
}

/**
 * Task fields returned by the create and update mutations. Selected through a
 * fragment so both mutations stay in sync when a field is added.
 */
export const TaskFieldsFragment = graphql(`
  fragment TaskFields on Task {
    id
    name
    dueDate
    pointEstimate
    position
    status
    tags
    assignee {
      id
      fullName
      avatar
    }
  }
`)

export const CreateTaskDocument = graphql(`
  mutation CreateTask($input: CreateTaskInput!) {
    createTask(input: $input) {
      id
      ...TaskFields
    }
  }
`)

export const UsersDocument = graphql(`
  query Users {
    users {
      id
      fullName
      avatar
    }
  }
`)

/**
 * Query options for the user list shared by the assignee pickers. Users
 * change rarely, so the list stays fresh for five minutes.
 */
export const usersQueryOptions = queryOptions({
  queryKey: ['users'],
  queryFn: () => graphqlClient.request(UsersDocument),
  staleTime: 5 * 60_000,
})

export const UpdateTaskDocument = graphql(`
  mutation UpdateTask($input: UpdateTaskInput!) {
    updateTask(input: $input) {
      id
      ...TaskFields
    }
  }
`)

export const DeleteTaskDocument = graphql(`
  mutation DeleteTask($input: DeleteTaskInput!) {
    deleteTask(input: $input) {
      id
    }
  }
`)
