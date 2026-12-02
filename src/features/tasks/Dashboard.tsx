import { TasksPage } from '@/features/tasks/TasksPage'
import { TasksView } from '@/features/tasks/TasksView'
import { useTaskFilters } from '@/features/tasks/use-task-filters'
import { useViewLayout } from '@/components/layout/view-layout'

export function Dashboard() {
  const { layout } = useViewLayout()
  const { input, filtered, sort } = useTaskFilters()
  return (
    <TasksPage title="Dashboard">
      <TasksView input={input} layout={layout} filtered={filtered} sort={sort} />
    </TasksPage>
  )
}
