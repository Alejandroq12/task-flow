import { useProfile } from '@/lib/profile'
import { QueryErrorAlert } from '@/components/ui/QueryErrorAlert'
import { TasksPage } from '@/features/tasks/TasksPage'
import { TasksView } from '@/features/tasks/TasksView'
import { useTaskFilters } from '@/features/tasks/use-task-filters'
import { useViewLayout } from '@/components/layout/view-layout'

export function MyTask() {
  const { layout } = useViewLayout()
  const { input, filtered } = useTaskFilters()
  const profile = useProfile()

  return (
    <TasksPage title="My Task">
      {profile.isPending && (
        <p role="status" className="p-4 text-body-m text-neutral-2">
          Loading your profile…
        </p>
      )}
      {profile.isError && (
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
        />
      )}
    </TasksPage>
  )
}
