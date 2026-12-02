import type { ReactNode } from 'react'
import { useIsMutating, type Mutation } from '@tanstack/react-query'
import { Toolbar } from '@/features/tasks/Toolbar'
import { FilterBar } from '@/features/tasks/FilterBar'
import { OfflineBanner } from '@/features/tasks/OfflineBanner'
import { useUnloadGuard } from '@/features/tasks/task-form-unload-guard'
import { useViewLayout } from '@/components/layout/view-layout'

const isQueued = (mutation: Mutation) => mutation.state.isPaused

interface TasksPageProps {
  /** Page name, used for the hidden h1 and the browser tab title. */
  title: string
  children: ReactNode
}

/** Shared frame of the task views: page title, toolbar, filter bar and offline notice. */
export function TasksPage({ title, children }: TasksPageProps) {
  const { layout, setLayout } = useViewLayout()
  // A save queued offline outlives the dialog that made it (a delete can be
  // closed while it waits) but not the tab: reloading would drop it unsent.
  useUnloadGuard(useIsMutating({ predicate: isQueued }) > 0)
  return (
    <div className="flex h-full flex-col gap-5 lg:gap-4">
      {/* React 19 hoists <title> into <head>; it needs a single string child. */}
      <title>{`${title} · Task Flow`}</title>
      <h1 className="sr-only">{title}</h1>
      <Toolbar layout={layout} onLayoutChange={setLayout} />
      <FilterBar />
      <OfflineBanner />
      {children}
    </div>
  )
}
