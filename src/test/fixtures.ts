import { vi } from 'vitest'
import { getOperationAST, type DocumentNode } from 'graphql'
import type { TypedDocumentNode } from '@graphql-typed-document-node/core'
import { graphqlClient } from '@/lib/graphql-client'
import { ProfileDocument } from '@/lib/profile'
import { TasksDocument, UsersDocument } from '@/features/tasks/queries'
import type { ProfileQuery, TasksQuery, UsersQuery } from '@/graphql/generated/graphql'

function daysFromNow(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return date.toISOString()
}

type FixtureTask = TasksQuery['tasks'][number]

/** Names of the four fixture tasks, which tests use to pick one out. */
export type FixtureTaskName = 'Slack' | 'Twitter' | 'Samsung' | 'Tesla'

/**
 * The four fixture tasks: Slack in Backlog, Twitter in To Do, Samsung and
 * Tesla in In Progress. Pass changes keyed by task name to vary some, e.g.
 * `makeFixtureTasks({ Twitter: { status: 'CANCELLED' } })`.
 */
export function makeFixtureTasks(
  changes: Partial<Record<FixtureTaskName, Partial<FixtureTask>>> = {},
): TasksQuery['tasks'] {
  const tasks: (FixtureTask & { name: FixtureTaskName })[] = [
    {
      id: 'task-1',
      creator: { id: 'user-1' },
      name: 'Slack',
      dueDate: daysFromNow(0),
      pointEstimate: 'FOUR',
      position: 1,
      createdAt: '2026-08-01T10:00:00.000Z',
      status: 'BACKLOG',
      tags: ['IOS', 'ANDROID'],
      assignee: { id: 'user-1', fullName: 'Jane Doe', avatar: null },
    },
    {
      id: 'task-2',
      creator: { id: 'user-2' },
      name: 'Twitter',
      dueDate: daysFromNow(-1),
      pointEstimate: 'EIGHT',
      position: 1,
      createdAt: '2026-08-02T10:00:00.000Z',
      status: 'TODO',
      tags: ['REACT'],
      assignee: null,
    },
    {
      id: 'task-3',
      creator: { id: 'user-1' },
      name: 'Samsung',
      dueDate: daysFromNow(5),
      pointEstimate: 'TWO',
      position: 2,
      createdAt: '2026-08-03T10:00:00.000Z',
      status: 'IN_PROGRESS',
      tags: ['NODE_JS', 'RAILS'],
      assignee: { id: 'user-2', fullName: 'Sam Lee', avatar: null },
    },
    {
      id: 'task-4',
      creator: { id: 'user-2' },
      name: 'Tesla',
      dueDate: daysFromNow(3),
      pointEstimate: 'ONE',
      position: 1,
      createdAt: '2026-08-04T10:00:00.000Z',
      status: 'IN_PROGRESS',
      tags: ['ANDROID'],
      assignee: null,
    },
  ]
  return tasks.map((task) => ({ ...task, ...changes[task.name] }))
}

export function makeFixtureUsers(): UsersQuery['users'] {
  return [
    { id: 'user-1', fullName: 'Jane Doe', avatar: null },
    { id: 'user-2', fullName: 'Sam Lee', avatar: null },
  ]
}

type FixtureProfile = ProfileQuery['profile']

/**
 * The signed-in user, who is assigned none of the fixture tasks. Pass changes
 * to vary it, e.g. `makeFixtureProfile({ avatar: 'https://example.com/me.png' })`.
 */
export function makeFixtureProfile(changes: Partial<FixtureProfile> = {}): FixtureProfile {
  return {
    id: 'user-9',
    fullName: 'Julio Quezada',
    email: 'julio@example.com',
    type: 'CANDIDATE',
    avatar: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...changes,
  }
}

type GraphqlRequest = (document: unknown, variables?: unknown) => Promise<unknown>

interface MockedClient {
  request: ReturnType<typeof vi.fn<GraphqlRequest>>
}

/**
 * The mocked `graphqlClient.request`, typed as a `vi.fn` so tests can stub
 * and inspect it. Despite the name it receives every operation (profile,
 * users, mutations), not only the tasks query.
 */
export function tasksRequestMock() {
  return (graphqlClient as unknown as MockedClient).request
}

/** The operation's name, for messages about a request nobody stubbed. */
function operationName(document: unknown): string {
  if (typeof document === 'object' && document !== null && 'definitions' in document) {
    const operation = getOperationAST(document as DocumentNode)
    if (operation?.name) return `the ${operation.name.value} operation`
  }
  return 'this request'
}

/**
 * The document and variables of one `graphqlClient.request` call. The client
 * takes either `(document, variables)` or a single `{ document, variables,
 * signal }` object (the tasks query uses the latter to pass its abort signal).
 */
function readCall(request: unknown, variables: unknown) {
  if (typeof request === 'object' && request !== null && 'document' in request) {
    // Object form: the variables travel inside the first argument.
    const { document, variables: inner } = request as { document: unknown; variables?: unknown }
    return { document, variables: inner }
  }
  return { document: request, variables }
}

/**
 * The variables of every request sent so far with `document`, oldest first,
 * whichever call form was used — e.g. `requestVariables(TasksDocument)` lists
 * the filter input of each tasks query.
 */
export function requestVariables<TVariables>(
  document: TypedDocumentNode<unknown, TVariables>,
): TVariables[] {
  return tasksRequestMock().mock.calls.flatMap(([request, variables]) => {
    const call = readCall(request, variables)
    return call.document === document ? [call.variables as TVariables] : []
  })
}

/**
 * Answers every request for `document` with `answer(variables)`, and hands
 * any other request to the behaviour set up before (usually
 * `mockApiResponses`). Throw inside `answer` to make the request fail.
 *
 * Prefer it to `mockResolvedValueOnce` for mutations: a "once" answer goes to
 * whichever request comes next, which may be a refetch of the tasks query
 * rather than the mutation the test meant to stub.
 *
 * @example
 * mockApiResponses()
 * answerRequest(DeleteTaskDocument, ({ input }) => ({ deleteTask: { id: input.id } }))
 */
export function answerRequest<TResult, TVariables>(
  document: TypedDocumentNode<TResult, TVariables>,
  answer: (variables: TVariables) => TResult | Promise<TResult>,
) {
  const mock = tasksRequestMock()
  const previous = mock.getMockImplementation()
  mock.mockImplementation((request: unknown, variables?: unknown) => {
    const call = readCall(request, variables)
    if (call.document === document) {
      // Through a promise, so an `answer` that throws rejects the request.
      return Promise.resolve().then(() => answer(call.variables as TVariables))
    }
    if (previous) return previous(request, variables)
    return Promise.reject(new Error(`Nothing answers ${operationName(call.document)}; stub it`))
  })
}

interface Settlers<TResult> {
  resolve: (result: TResult) => void
  reject: (error: Error) => void
}

/**
 * Keeps every request for `document` waiting until the test answers it, so a
 * pending state ("Updating…", a retry in flight, a skeleton) can be asserted
 * before the request settles. Other requests go to the behaviour set up
 * before, as with `answerRequest`.
 *
 * `resolve` and `reject` settle every request waiting at that moment, oldest
 * first, and throw if none is, which usually means the test answered before
 * the app sent it. Wrap them in `act()`, since settling updates components.
 *
 * @example
 * mockApiResponses()
 * const save = holdRequest(UpdateTaskDocument)
 * await user.click(screen.getByRole('button', { name: 'Update' }))
 * expect(screen.getByRole('button', { name: 'Updating…' })).toBeInTheDocument()
 * act(() => {
 *   save.reject(new Error('Server down'))
 * })
 */
export function holdRequest<TResult>(document: TypedDocumentNode<TResult, never>) {
  const waiting: Settlers<TResult>[] = []
  answerRequest(
    document,
    () =>
      new Promise<TResult>((resolve, reject) => {
        waiting.push({ resolve, reject })
      }),
  )
  const settleAll = (settle: (request: Settlers<TResult>) => void) => {
    if (waiting.length === 0) {
      throw new Error(`No request for ${operationName(document)} is waiting to be answered`)
    }
    for (const request of waiting.splice(0)) settle(request)
  }
  return {
    /** How many requests for `document` are waiting for an answer. */
    get pending() {
      return waiting.length
    },
    resolve(result: TResult) {
      settleAll((request) => {
        request.resolve(result)
      })
    },
    reject(error: Error) {
      settleAll((request) => {
        request.reject(error)
      })
    },
  }
}

interface FixtureApi {
  tasks?: TasksQuery['tasks']
  users?: UsersQuery['users']
  profile?: ProfileQuery['profile']
}

/**
 * Answers the profile, users and tasks queries from fixtures, so a test only
 * spells out the data it cares about. Expects `@/lib/graphql-client` to be
 * mocked with `vi.fn()` (see `tasksRequestMock`).
 *
 * Any other request (a mutation, a query added later) is rejected with an
 * error naming its operation, rather than answered with data of the wrong
 * shape; stub those in the test with `answerRequest`.
 */
export function mockApiResponses({
  tasks = makeFixtureTasks(),
  users = makeFixtureUsers(),
  profile = makeFixtureProfile(),
}: FixtureApi = {}) {
  tasksRequestMock().mockImplementation((request: unknown) => {
    const { document } = readCall(request, undefined)
    if (document === ProfileDocument) return Promise.resolve({ profile })
    if (document === UsersDocument) return Promise.resolve({ users })
    if (document === TasksDocument) return Promise.resolve({ tasks })
    return Promise.reject(
      new Error(`mockApiResponses has no answer for ${operationName(document)}; stub it`),
    )
  })
}
