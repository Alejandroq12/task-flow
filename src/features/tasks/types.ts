import type { Status, TasksQuery } from '@/graphql/generated/graphql'

/** A task exactly as the Tasks query returns it. */
export type ApiTask = TasksQuery['tasks'][number]

/** One status lane of the board or list view, tasks already in display order. */
export interface BoardColumn {
  status: Status
  /** Human-readable status name shown as the column heading. */
  title: string
  tasks: ApiTask[]
}
