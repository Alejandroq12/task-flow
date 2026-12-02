import type { Status, TasksQuery } from '@/graphql/generated/graphql'

export type ApiTask = TasksQuery['tasks'][number]

export interface BoardColumn {
  status: Status
  title: string
  tasks: ApiTask[]
}
