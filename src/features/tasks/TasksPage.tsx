import type { ReactNode } from 'react'
import { Toolbar } from '@/features/tasks/Toolbar'
import { FilterBar } from '@/features/tasks/FilterBar'
import { OfflineBanner } from '@/features/tasks/OfflineBanner'
import { useViewLayout } from '@/components/layout/view-layout'

interface TasksPageProps {
  /** Page name, used for the hidden h1 and the browser tab title. */
  title: string
  children: ReactNode
}

/** Shared frame of the task views: page title, toolbar, filter bar and offline notice. */
export function TasksPage({ title, children }: TasksPageProps) {
  const { layout, setLayout } = useViewLayout()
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
