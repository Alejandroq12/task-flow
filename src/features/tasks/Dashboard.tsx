import { Toolbar } from '@/features/tasks/Toolbar'
import { FilterBar } from '@/features/tasks/FilterBar'
import { TasksView } from '@/features/tasks/TasksView'
import { useTaskFilters } from '@/features/tasks/use-task-filters'
import { useViewLayout } from '@/components/layout/view-layout'

export function Dashboard() {
  const { layout, setLayout } = useViewLayout()
  const { input, filtered } = useTaskFilters()
  return (
    <div className="flex h-full flex-col gap-5 lg:gap-4">
      {/* React 19 hoists <title> into <head>, so each view names its own tab. */}
      <title>Dashboard · Task Flow</title>
      <h1 className="sr-only">Dashboard</h1>
      <Toolbar layout={layout} onLayoutChange={setLayout} />
      <FilterBar />
      <TasksView input={input} layout={layout} filtered={filtered} />
    </div>
  )
}
