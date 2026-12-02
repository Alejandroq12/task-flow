import { useProfile } from '@/lib/profile'
import { QueryErrorAlert } from '@/components/ui/QueryErrorAlert'
import { TasksPage } from '@/features/tasks/TasksPage'
import { TasksSkeleton, TasksView } from '@/features/tasks/TasksView'
import { useTaskFilters } from '@/features/tasks/use-task-filters'
import { useViewLayout } from '@/components/layout/view-layout'

export function MyTask() {
  const { layout } = useViewLayout()
  const { input, filtered, sort } = useTaskFilters()
  const profile = useProfile()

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
          message="Something went wrong while loading your profile."
          onRetry={() => {
            void profile.refetch()
          }}
          retrying={profile.isFetching}
        />
      )}
      {profile.data !== undefined && (
        <TasksView
          input={{ ...input, assigneeId: profile.data.profile.id }}
          layout={layout}
          filtered={filtered}
          sort={sort}
        />
      )}
    </TasksPage>
  )
}
