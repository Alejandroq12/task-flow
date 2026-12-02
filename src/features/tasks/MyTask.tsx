import { useMemo } from 'react'
import { useProfile } from '@/lib/profile'
import { QueryErrorAlert } from '@/components/ui/QueryErrorAlert'
import { TasksPage } from '@/features/tasks/TasksPage'
import { loadErrorHint } from '@/features/tasks/queries'
import { TasksSkeleton, TasksView, type TasksEmptyMessage } from '@/features/tasks/TasksView'
import { useTaskFilters } from '@/features/tasks/use-task-filters'
import { useClearTaskFilters } from '@/features/tasks/use-clear-task-filters'
import { useViewLayout } from '@/components/layout/view-layout'

// A task created with the + button is not assigned to anyone by default, so
// the board's "create a task" hint would not make one appear here.
const MY_TASK_EMPTY_MESSAGE: TasksEmptyMessage = {
  title: 'No tasks assigned to you',
  hint: 'Tasks show up here once they are assigned to you.',
}

export function MyTask() {
  const { layout } = useViewLayout()
  const { input, filtered, sort } = useTaskFilters()
  const clearFilters = useClearTaskFilters()
  const profile = useProfile()
  const profileId = profile.data?.profile.id
  // Stable while the filters and the profile are, so TasksView keeps its
  // memoized query options across this page's profile-refresh renders.
  const myInput = useMemo(
    () => (profileId === undefined ? null : { ...input, assigneeId: profileId }),
    [input, profileId],
  )

  return (
    <TasksPage title="My Task">
      {/* The tasks query needs the profile id, so its skeleton stands in for
          both loads instead of a text line followed by a second placeholder. */}
      {profile.isPending && (
        <TasksSkeleton layout={layout} paused={profile.fetchStatus === 'paused'} />
      )}
      {/* Only a failed first load blocks the page; a failed background refresh
          keeps the profile already loaded, so the board stays as it is. */}
      {profile.isError && profile.data === undefined && (
        <QueryErrorAlert
          message={`Something went wrong while loading your profile. ${loadErrorHint(profile.error)}`}
          onRetry={() => {
            void profile.refetch()
          }}
          // Paused counts too: a retry made offline waits for the connection.
          retrying={profile.fetchStatus !== 'idle'}
        />
      )}
      {myInput !== null && (
        <TasksView
          input={myInput}
          layout={layout}
          filtered={filtered}
          emptyMessage={MY_TASK_EMPTY_MESSAGE}
          onClearFilters={clearFilters}
          sort={sort}
        />
      )}
    </TasksPage>
  )
}
