import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TaskActions } from '@/features/tasks/TaskActions'
import { TaskDialogsProvider } from '@/features/tasks/TaskDialogs'
import { makeFixtureTasks } from '@/test/fixtures'
import type { ApiTask } from '@/features/tasks/types'

// The real dialogs need the query client and notifications; these stand-ins
// keep the tests on the menu itself and on how it hands off to a dialog.
vi.mock('@/features/tasks/EditTaskModal', async () => {
  const { createElement } = await import('react')
  return {
    EditTaskModal: ({ task, onClose }: { task: ApiTask; onClose: () => void }) =>
      createElement(
        'div',
        { role: 'dialog', 'aria-label': `Edit ${task.name}` },
        createElement('button', { type: 'button', onClick: onClose }, 'Close'),
      ),
  }
})

vi.mock('@/features/tasks/DeleteTaskDialog', async () => {
  const { createElement } = await import('react')
  return {
    DeleteTaskDialog: ({ task, onClose }: { task: ApiTask; onClose: () => void }) =>
      createElement(
        'div',
        { role: 'alertdialog', 'aria-label': `Delete ${task.name}` },
        createElement('button', { type: 'button', onClick: onClose }, 'Close'),
      ),
  }
})

function firstFixtureTask(): ApiTask {
  const [first] = makeFixtureTasks()
  if (first === undefined) throw new Error('Missing fixture task')
  return first
}

const task = firstFixtureTask()

function renderActions() {
  const user = userEvent.setup()
  const view = render(<TaskActions task={task} />)
  const trigger = screen.getByRole('button', { name: 'Task options for Slack' })
  return { user, trigger, container: view.container }
}

const menuItem = (name: string) => screen.getByRole('menuitem', { name })

describe('TaskActions trigger', () => {
  it('is a collapsed menu button named after its task', () => {
    const { trigger } = renderActions()
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu')
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(trigger).not.toHaveAttribute('aria-controls')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('opens a menu labelled by the trigger and focuses its first item', async () => {
    const { user, trigger } = renderActions()
    await user.click(trigger)

    const menu = screen.getByRole('menu', { name: 'Task options for Slack' })
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    expect(trigger).toHaveAttribute('aria-controls', menu.id)
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Edit',
      'Delete',
    ])
    expect(menuItem('Edit')).toHaveFocus()
  })

  it('opens at the first item with ArrowDown and at the last with ArrowUp', async () => {
    const { user, trigger } = renderActions()
    trigger.focus()
    await user.keyboard('{ArrowDown}')
    expect(menuItem('Edit')).toHaveFocus()

    await user.keyboard('{Escape}')
    await user.keyboard('{ArrowUp}')
    expect(menuItem('Delete')).toHaveFocus()
  })

  it('closes on an outside click and keeps focus on the trigger', async () => {
    const { user, trigger } = renderActions()
    await user.click(trigger)
    // The open menu's backdrop sits over the page, trigger included.
    await user.click(screen.getByRole('button', { name: 'Close menu' }))
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(trigger).toHaveFocus()
  })
})

describe('TaskActions menu keyboard', () => {
  it('moves between items with the arrow keys, wrapping at both ends', async () => {
    const { user, trigger } = renderActions()
    await user.click(trigger)

    await user.keyboard('{ArrowDown}')
    expect(menuItem('Delete')).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(menuItem('Edit')).toHaveFocus()
    await user.keyboard('{ArrowUp}')
    expect(menuItem('Delete')).toHaveFocus()
  })

  it('jumps to the last and first items with End and Home', async () => {
    const { user, trigger } = renderActions()
    await user.click(trigger)

    await user.keyboard('{End}')
    expect(menuItem('Delete')).toHaveFocus()
    await user.keyboard('{Home}')
    expect(menuItem('Edit')).toHaveFocus()
  })

  it('jumps to an item by its first letter and ignores letters that match nothing', async () => {
    const { user, trigger } = renderActions()
    await user.click(trigger)

    await user.keyboard('d')
    expect(menuItem('Delete')).toHaveFocus()
    await user.keyboard('E')
    expect(menuItem('Edit')).toHaveFocus()
    await user.keyboard('x')
    expect(menuItem('Edit')).toHaveFocus()
  })

  it('keeps typed characters from reaching page shortcuts, even without a match', async () => {
    const { user, trigger } = renderActions()
    await user.click(trigger)
    const handled: boolean[] = []
    const onKeyDown = (event: KeyboardEvent) => {
      handled.push(event.defaultPrevented)
    }
    window.addEventListener('keydown', onKeyDown)
    try {
      await user.keyboard('n/')
    } finally {
      window.removeEventListener('keydown', onKeyDown)
    }
    expect(handled).toEqual([true, true])
    expect(screen.getByRole('menu')).toBeInTheDocument()
  })

  it('closes on Escape and returns focus to the trigger', async () => {
    const { user, trigger } = renderActions()
    await user.click(trigger)

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
  })

  it('leaves keys pressed with Ctrl to the browser', async () => {
    const { user, trigger } = renderActions()
    await user.click(trigger)
    const handled: boolean[] = []
    const onKeyDown = (event: KeyboardEvent) => {
      handled.push(event.defaultPrevented)
    }
    window.addEventListener('keydown', onKeyDown)
    try {
      await user.keyboard('{Control>}d{/Control}')
    } finally {
      window.removeEventListener('keydown', onKeyDown)
    }
    // Control itself, then Ctrl+D: neither is type-ahead.
    expect(handled).toEqual([false, false])
    expect(menuItem('Edit')).toHaveFocus()
  })

  it('activates the focused item with Space', async () => {
    const { user, trigger } = renderActions()
    await user.click(trigger)
    await user.keyboard('{ArrowDown}[Space]')
    expect(screen.getByRole('alertdialog', { name: 'Delete Slack' })).toBeInTheDocument()
  })

  it('marks the Escape that closes it as handled', async () => {
    const { user, trigger } = renderActions()
    await user.click(trigger)
    const handled: boolean[] = []
    const onKeyDown = (event: KeyboardEvent) => {
      handled.push(event.defaultPrevented)
    }
    window.addEventListener('keydown', onKeyDown)
    try {
      await user.keyboard('{Escape}')
      // With the menu closed, Escape on the trigger is left to the page.
      await user.keyboard('{Escape}')
    } finally {
      window.removeEventListener('keydown', onKeyDown)
    }
    expect(handled).toEqual([true, false])
  })

  it('closes when focus tabs away', async () => {
    const { user, trigger } = renderActions()
    await user.click(trigger)

    await user.tab()
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
  })
})

describe('TaskActions dialogs', () => {
  it('opens the edit dialog outside the card and refocuses the trigger on close', async () => {
    const { user, trigger, container } = renderActions()
    await user.click(trigger)
    await user.click(menuItem('Edit'))

    const dialog = screen.getByRole('dialog', { name: 'Edit Slack' })
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(container).not.toContainElement(dialog)

    await user.click(screen.getByRole('button', { name: 'Close' }))
    expect(dialog).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
  })

  it('opens the delete dialog from the keyboard', async () => {
    const { user, trigger } = renderActions()
    trigger.focus()
    await user.keyboard('{ArrowUp}{Enter}')

    expect(screen.getByRole('alertdialog', { name: 'Delete Slack' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'Edit Slack' })).not.toBeInTheDocument()
  })
})

/** Renders the task's options in one of two columns, as the board does after a status change. */
function Columns({ column }: { column: 'first' | 'second' }) {
  return (
    <>
      <section aria-label="First">{column === 'first' && <TaskActions task={task} />}</section>
      <section aria-label="Second">{column === 'second' && <TaskActions task={task} />}</section>
      <button type="button">Elsewhere</button>
    </>
  )
}

const optionsIn = (column: string) =>
  within(screen.getByRole('region', { name: column })).getByRole('button', {
    name: 'Task options for Slack',
  })

describe('TaskActions when its task moves', () => {
  it('keeps focus on the options button as it moves to another column', () => {
    const { rerender } = render(<Columns column="first" />)
    optionsIn('First').focus()

    rerender(<Columns column="second" />)
    expect(optionsIn('Second')).toHaveFocus()
  })

  it('hands focus over when the move closes an open dialog', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<Columns column="first" />)
    await user.click(optionsIn('First'))
    await user.click(menuItem('Edit'))

    rerender(<Columns column="second" />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(optionsIn('Second')).toHaveFocus()
  })

  it('leaves focus alone when it was elsewhere', () => {
    const { rerender } = render(<Columns column="first" />)
    const elsewhere = screen.getByRole('button', { name: 'Elsewhere' })
    elsewhere.focus()

    rerender(<Columns column="second" />)
    expect(elsewhere).toHaveFocus()
  })

  it('moves focus to the next task when its task is removed', async () => {
    const [, other] = makeFixtureTasks()
    if (other === undefined) throw new Error('Missing fixture task')
    const { rerender } = render(
      <>
        <TaskActions key={task.id} task={task} />
        <TaskActions key={other.id} task={other} />
      </>,
    )
    screen.getByRole('button', { name: 'Task options for Slack' }).focus()

    rerender(<TaskActions key={other.id} task={other} />)
    await Promise.resolve()
    expect(screen.getByRole('button', { name: 'Task options for Twitter' })).toHaveFocus()
  })

  it('does not steal focus when the task comes back later', async () => {
    const { rerender } = render(<Columns column="first" />)
    optionsIn('First').focus()
    // The task disappears (deleted or filtered out), then returns on a later render.
    rerender(<section aria-label="Empty" />)
    await Promise.resolve()

    rerender(<Columns column="second" />)
    expect(optionsIn('Second')).not.toHaveFocus()
  })
})

function secondFixtureTask(): ApiTask {
  const [, second] = makeFixtureTasks()
  if (second === undefined) throw new Error('Missing fixture task')
  return second
}

/** Both tasks' options under one dialog host, as TaskBoard and TaskList render them. */
function HostedTasks({ tasks }: { tasks: ApiTask[] }) {
  return (
    <TaskDialogsProvider>
      {tasks.map((each) => (
        <TaskActions key={each.id} task={each} />
      ))}
    </TaskDialogsProvider>
  )
}

describe('TaskActions inside a TaskDialogsProvider', () => {
  // The stand-in dialogs take no focus; the real ones move it inside, which
  // the tests below do by hand before the board changes behind the dialog.
  const focusDialog = () => {
    screen.getByRole('button', { name: 'Close' }).focus()
  }

  it('keeps the dialog open while its task moves and then focuses the moved button', async () => {
    const user = userEvent.setup()
    const { rerender } = render(
      <TaskDialogsProvider>
        <Columns column="first" />
      </TaskDialogsProvider>,
    )
    await user.click(optionsIn('First'))
    await user.click(menuItem('Edit'))
    focusDialog()

    rerender(
      <TaskDialogsProvider>
        <Columns column="second" />
      </TaskDialogsProvider>,
    )
    expect(screen.getByRole('dialog', { name: 'Edit Slack' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(optionsIn('Second')).toHaveFocus()
  })

  it('focuses the next task when its task is gone as the dialog closes', async () => {
    const user = userEvent.setup()
    const other = secondFixtureTask()
    const { rerender } = render(<HostedTasks tasks={[task, other]} />)
    await user.click(screen.getByRole('button', { name: 'Task options for Slack' }))
    await user.click(menuItem('Delete'))
    focusDialog()

    rerender(<HostedTasks tasks={[other]} />)
    await user.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.getByRole('button', { name: 'Task options for Twitter' })).toHaveFocus()
  })

  it('focuses the previous task when the last one is gone as the dialog closes', async () => {
    const user = userEvent.setup()
    const other = secondFixtureTask()
    const { rerender } = render(<HostedTasks tasks={[task, other]} />)
    await user.click(screen.getByRole('button', { name: 'Task options for Twitter' }))
    await user.click(menuItem('Delete'))
    focusDialog()

    rerender(<HostedTasks tasks={[task]} />)
    await user.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.getByRole('button', { name: 'Task options for Slack' })).toHaveFocus()
  })
})

/** A layout box at `top` with `height`, as getBoundingClientRect reports it. */
const box = (top: number, height: number) =>
  ({ top, bottom: top + height, height, left: 0, right: 0, width: 0, x: 0, y: top }) as DOMRect

describe('TaskActions menu placement', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  /** Lays the trigger out at `triggerTop` in the 768px jsdom viewport, with an 80px menu. */
  function layOut(triggerTop: number) {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      return this.getAttribute('role') === 'menu' ? box(0, 80) : box(triggerTop, 32)
    })
  }

  it('opens below the trigger when there is room', async () => {
    layOut(100)
    const { user, trigger } = renderActions()
    await user.click(trigger)
    expect(screen.getByRole('menu')).not.toHaveAttribute('data-side')
  })

  it('opens above the trigger when it would be cut off below', async () => {
    layOut(700)
    const { user, trigger } = renderActions()
    await user.click(trigger)
    expect(screen.getByRole('menu')).toHaveAttribute('data-side', 'top')
    expect(menuItem('Edit')).toHaveFocus()
  })
})
