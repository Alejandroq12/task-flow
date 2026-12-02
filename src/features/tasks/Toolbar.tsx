import { useEffect, useState, type ComponentType } from 'react'
import { GridIcon, ListIcon, type IconProps } from '@/components/ui/icons'
import { PlusIcon } from '@/features/tasks/icons'
import { CreateTaskModal } from '@/features/tasks/CreateTaskModal'
import type { BoardLayout } from '@/components/layout/view-layout'
import { shouldIgnoreShortcut } from '@/components/layout/keyboard-shortcuts'

const MOBILE_TABS: { label: string; value: BoardLayout }[] = [
  { label: 'Dashboard', value: 'grid' },
  { label: 'Task', value: 'list' },
]

const VIEW_TOGGLES: { label: string; value: BoardLayout; Icon: ComponentType<IconProps> }[] = [
  { label: 'List view', value: 'list', Icon: ListIcon },
  { label: 'Grid view', value: 'grid', Icon: GridIcon },
]

/**
 * Keys that open the create-task dialog from anywhere on the page. Compared
 * as-is rather than via `event.key.toLowerCase()`: browser autofill fires
 * keydown events with no `key` at all, which would throw.
 */
const ADD_TASK_KEYS = new Set(['n', 'N'])

/**
 * Whether focus is inside the panel an expanded trigger controls, such as a
 * filter chip's options, where letters drive type-ahead instead. A letter that
 * matches no option is left unhandled there, and must not open a dialog over
 * the panel. Matching on aria-controls keeps controls that merely sit next to
 * an expanded button (e.g. beside the open mobile search) responsive.
 */
const isInOpenPanel = (target: EventTarget | null) =>
  target instanceof Node &&
  [...document.querySelectorAll('[aria-expanded="true"][aria-controls]')].some((trigger) => {
    const panelId = trigger.getAttribute('aria-controls')
    return panelId !== null && document.getElementById(panelId)?.contains(target) === true
  })

interface ToolbarProps {
  layout: BoardLayout
  onLayoutChange: (layout: BoardLayout) => void
}

export function Toolbar({ layout, onLayoutChange }: ToolbarProps) {
  const [createOpen, setCreateOpen] = useState(false)
  const openCreate = () => {
    setCreateOpen(true)
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // Stands down while typing, for modified or handled keys, and while a
      // modal dialog (this one, edit task, delete confirmation) is open.
      if (
        !ADD_TASK_KEYS.has(event.key) ||
        shouldIgnoreShortcut(event) ||
        isInOpenPanel(event.target)
      ) {
        return
      }
      event.preventDefault()
      setCreateOpen(true)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [])
  return (
    <div>
      <div role="group" aria-label="Layout" className="-mx-4 flex lg:hidden">
        {MOBILE_TABS.map((tab) => (
          <button
            key={tab.label}
            type="button"
            aria-pressed={layout === tab.value}
            onClick={() => {
              onLayoutChange(tab.value)
            }}
            className="flex flex-1 flex-col"
          >
            <span
              className={`w-full pt-3 pb-2 text-center text-body-s ${layout === tab.value ? 'text-primary-3' : 'text-neutral-2'}`}
            >
              {tab.label}
            </span>
            <span
              className={`h-0.5 w-full ${layout === tab.value ? 'bg-primary-4' : 'bg-transparent'}`}
            />
          </button>
        ))}
      </div>
      <div className="hidden items-center justify-between py-1 lg:flex">
        <div role="group" aria-label="Layout" className="flex h-10 w-20 rounded-lg bg-neutral-5">
          {VIEW_TOGGLES.map(({ label, value, Icon }) => (
            <button
              key={value}
              type="button"
              aria-label={label}
              title={label}
              aria-pressed={layout === value}
              onClick={() => {
                onLayoutChange(value)
              }}
              className={`flex size-10 items-center justify-center rounded-lg ${
                layout === value ? 'border border-primary-4 text-primary-4' : 'text-neutral-1'
              }`}
            >
              <Icon className="size-6" />
            </button>
          ))}
        </div>
        <button
          type="button"
          aria-label="Add task"
          title="Add task (N)"
          aria-keyshortcuts="N"
          aria-haspopup="dialog"
          onClick={openCreate}
          className="flex size-10 items-center justify-center rounded-lg bg-primary-4"
        >
          <PlusIcon className="size-6 text-neutral-1" />
        </button>
      </div>
      <button
        type="button"
        aria-label="Add task"
        aria-keyshortcuts="N"
        aria-haspopup="dialog"
        onClick={openCreate}
        className="fixed right-4 bottom-4 z-20 flex size-16 items-center justify-center rounded-full bg-primary-4 lg:hidden"
      >
        <PlusIcon className="size-7 text-neutral-1" />
      </button>
      {createOpen && (
        <CreateTaskModal
          onClose={() => {
            setCreateOpen(false)
          }}
        />
      )}
    </div>
  )
}
