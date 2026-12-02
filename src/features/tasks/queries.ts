import { graphql } from '@/graphql/generated'
import type { FilterTaskInput } from '@/graphql/generated/graphql'

/**
 * Query keys for task lists. Invalidate `taskKeys.all` after any task mutation
 * so every filtered list refetches.
 */
export const taskKeys = {
  all: ['tasks'] as const,
  list: (input: FilterTaskInput) => [...taskKeys.all, input] as const,
}

export const TasksDocument = graphql(`
  query Tasks($input: FilterTaskInput!) {
    tasks(input: $input) {
      id
      name
      dueDate
      pointEstimate
      position
      createdAt
      status
      tags
      creator {
        id
      }
      assignee {
        id
        fullName
        avatar
      }
    }
  }
`)

export const CreateTaskDocument = graphql(`
  mutation CreateTask($input: CreateTaskInput!) {
    createTask(input: $input) {
      id
      name
      dueDate
      pointEstimate
      position
      status
      tags
      assignee {
        id
        fullName
        avatar
      }
    }
  }
`)

export const UsersDocument = graphql(`
  query Users {
    users {
      id
      fullName
      avatar
    }
  }
`)

export const UpdateTaskDocument = graphql(`
  mutation UpdateTask($input: UpdateTaskInput!) {
    updateTask(input: $input) {
      id
      name
      dueDate
      pointEstimate
      position
      status
      tags
      assignee {
        id
        fullName
        avatar
      }
    }
  }
`)

export const DeleteTaskDocument = graphql(`
  mutation DeleteTask($input: DeleteTaskInput!) {
    deleteTask(input: $input) {
      id
    }
  }
`)
