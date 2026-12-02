import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
  type KeyboardEvent,
} from 'react'
import { createPortal } from 'react-dom'
import type { IconProps } from '@/components/ui/icons'
import { DotsIcon, EditIcon, TrashIcon } from '@/features/tasks/icons'
import { EditTaskModal } from '@/features/tasks/EditTaskModal'
import { DeleteTaskDialog } from '@/features/tasks/DeleteTaskDialog'
import type { ApiTask } from '@/features/tasks/types'

type DialogName = 'edit' | 'delete'

interface MenuItem {
  dialog: DialogName
  label: string
  Icon: ComponentType<IconProps>
}

const MENU_ITEMS: MenuItem[] = [
  { dialog: 'edit', label: 'Edit', Icon: EditIcon },
  { dialog: 'delete', label: 'Delete', Icon: TrashIcon },
]

/**
 * The task whose options button should take focus as it mounts. Moving a task
 * to another column or list group (an edit of its status) remounts its card
 * there, which would drop keyboard focus to <body>; the old button leaves its
 * task id here as it unmounts and the new one picks it up in the same commit.
 */
let focusHandoff: string | null = null

/**
 * Top and bottom edges of the area an open menu can be seen in: the nearest
 * ancestor that clips its overflow (a board column, the list), within the
 * viewport.
 */
function visibleBounds(element: HTMLElement): { top: number; bottom: number } {
  for (let node = element.parentElement; node !== null; node = node.parentElement) {
    if (/auto|scroll|hidden|clip/.test(getComputedStyle(node).overflowY)) {
      const rect = node.getBoundingClientRect()
      return { top: Math.max(rect.top, 0), bottom: Math.min(rect.bottom, window.innerHeight) }
    }
  }
  return { top: 0, bottom: window.innerHeight }
}

/** A single visible character typed without Ctrl, Meta or Alt (Space excluded). */
const isPrintableKey = (event: KeyboardEvent) =>
  !event.ctrlKey && !event.metaKey && !event.altKey && /^\S$/u.test(event.key)

/**
 * Type-ahead: index of the next item after `current` whose label starts with
 * the typed character, wrapping around, or -1 when the key is not a letter or
 * digit or no item matches.
 */
function typeAheadIndex(event: KeyboardEvent, items: HTMLElement[], current: number): number {
  if (event.ctrlKey || event.metaKey || event.altKey || !/^[\p{L}\p{N}]$/u.test(event.key)) {
    return -1
  }
  const char = event.key.toLocaleLowerCase()
  for (let step = 1; step <= items.length; step++) {
    const index = (current + step) % items.length
    const label = items[index]?.textContent?.trim().toLocaleLowerCase() ?? ''
    if (label.startsWith(char)) return index
  }
  return -1
}

export function TaskActions({ task }: { task: ApiTask }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [dialog, setDialog] = useState<DialogName | null>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  // Which item receives focus when the menu opens: ArrowUp on the trigger
  // starts from the last item, every other way of opening from the first.
  const initialFocusRef = useRef<'first' | 'last'>('first')
  const triggerId = useId()
  const menuId = useId()
  const wrapperRef = useRef<HTMLDivElement>(null)
  const dialogOpenRef = useRef(false)

  useEffect(() => {
    dialogOpenRef.current = dialog !== null
  }, [dialog])

  // Layout effects: the cleanup must run while the old button is still in the
  // document (and focused), and the new button must take focus before paint.
  useLayoutEffect(() => {
    if (focusHandoff === task.id) {
      focusHandoff = null
      triggerRef.current?.focus()
    }
    const wrapper = wrapperRef.current
    const trigger = triggerRef.current
    return () => {
      if (!dialogOpenRef.current && !wrapper?.contains(document.activeElement)) return
      const id = task.id
      focusHandoff = id
      // Still in the document here: note the next task's options button (the
      // previous one for the last task) in case this task does not come back.
      const triggers = [...document.querySelectorAll<HTMLElement>('[data-task-options]')]
      const index = trigger === null ? -1 : triggers.indexOf(trigger)
      const neighbour = index === -1 ? undefined : (triggers[index + 1] ?? triggers[index - 1])
      queueMicrotask(() => {
        if (focusHandoff !== id) return
        // Unclaimed by the end of this commit: the task was deleted or filtered
        // out. Drop the handoff so a later mount of the task cannot steal focus,
        // and continue from the neighbouring task instead of <body>.
        focusHandoff = null
        const active = document.activeElement
        if ((active === null || active === document.body) && neighbour?.isConnected) {
          neighbour.focus()
        }
      })
    }
  }, [task.id])

  // Open upwards when the menu would be cut off below (the last card of a
  // column, the last rows of the list) and there is room above. Runs before
  // paint and before focus moves in, which would scroll a clipped item into view.
  useLayoutEffect(() => {
    const menu = menuRef.current
    const wrapper = wrapperRef.current
    if (!menuOpen || menu === null || wrapper === null) return
    const { top, bottom } = visibleBounds(wrapper)
    const trigger = wrapper.getBoundingClientRect()
    // Plus the 4px gap (mt-1 / mb-1) between the trigger and the menu.
    const height = menu.getBoundingClientRect().height + 4
    if (trigger.bottom + height > bottom && trigger.top - height >= top) {
      menu.dataset.side = 'top'
    }
  }, [menuOpen])

  // WAI-ARIA menu button pattern: opening the menu moves focus into it.
  useEffect(() => {
    if (!menuOpen || menuRef.current === null) return
    const items = menuRef.current.querySelectorAll<HTMLElement>('[role="menuitem"]')
    const target = initialFocusRef.current === 'last' ? items[items.length - 1] : items[0]
    target?.focus()
    initialFocusRef.current = 'first'
  }, [menuOpen])

  const moveFocus = (event: KeyboardEvent<HTMLDivElement>) => {
    // Tabbing away must not leave an orphaned menu open behind the focus.
    // Parking focus on the trigger first lets the browser continue Tab or
    // Shift+Tab from a node that stays mounted instead of the removed item.
    if (event.key === 'Tab') {
      triggerRef.current?.focus()
      setMenuOpen(false)
      return
    }
    const items = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]')]
    if (items.length === 0) return
    const current = items.findIndex((item) => item === document.activeElement)
    const last = items.length - 1
    const next: Record<string, number> = {
      ArrowDown: current >= last ? 0 : current + 1,
      ArrowUp: current <= 0 ? last : current - 1,
      Home: 0,
      End: last,
    }
    const target = items[next[event.key] ?? typeAheadIndex(event, items, current)]
    // Typed characters belong to type-ahead even when no item matches, so they
    // never reach page shortcuts ("n" creates a task, "/" searches) that skip
    // handled keys and would otherwise act behind the open menu.
    if (target === undefined && !isPrintableKey(event)) return
    event.preventDefault()
    target?.focus()
  }

  const openDialog = (which: DialogName) => {
    // The dialog returns focus on close to whatever was focused as it opened.
    // That would be this menu item, which unmounts with the menu, so park
    // focus on the trigger first.
    triggerRef.current?.focus()
    setMenuOpen(false)
    setDialog(which)
  }

  const closeDialog = () => {
    setDialog(null)
    triggerRef.current?.focus()
  }

  return (
    <div
      ref={wrapperRef}
      className="relative shrink-0"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !menuOpen) return
        // Handled here: window-level Escape handlers that skip handled keys
        // must not also close something behind the menu.
        event.preventDefault()
        // The focused menu item unmounts with the menu; send focus back to the
        // trigger so keyboard users are not dropped at the top of the page.
        setMenuOpen(false)
        triggerRef.current?.focus()
      }}
    >
      <button
        ref={triggerRef}
        id={triggerId}
        data-task-options=""
        type="button"
        aria-label={`Task options for ${task.name}`}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        aria-controls={menuOpen ? menuId : undefined}
        onClick={() => {
          setMenuOpen((current) => !current)
        }}
        onKeyDown={(event) => {
          if ((event.key !== 'ArrowDown' && event.key !== 'ArrowUp') || menuOpen) return
          event.preventDefault()
          initialFocusRef.current = event.key === 'ArrowUp' ? 'last' : 'first'
          setMenuOpen(true)
        }}
        className="flex size-8 items-center justify-center rounded text-neutral-2 hover:bg-neutral-2/10 hover:text-neutral-1 aria-expanded:bg-neutral-2/10 aria-expanded:text-neutral-1"
      >
        <DotsIcon className="size-6" />
      </button>
      {menuOpen && (
        <>
          <button
            type="button"
            aria-label="Close menu"
            tabIndex={-1}
            onClick={() => {
              // Clicking focuses this backdrop in most browsers, and it unmounts
              // with the menu; hand focus back to the trigger instead of <body>.
              setMenuOpen(false)
              triggerRef.current?.focus()
            }}
            className="fixed inset-0 z-10 cursor-default"
          />
          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            aria-labelledby={triggerId}
            onKeyDown={moveFocus}
            className="absolute top-full right-0 z-20 mt-1 flex w-max flex-col rounded-lg border border-neutral-2 bg-neutral-3 py-2 shadow-drop-large data-[side=top]:top-auto data-[side=top]:bottom-full data-[side=top]:mt-0 data-[side=top]:mb-1"
          >
            {MENU_ITEMS.map(({ dialog: which, label, Icon }) => (
              <button
                key={which}
                type="button"
                role="menuitem"
                tabIndex={-1}
                onClick={() => {
                  openDialog(which)
                }}
                className="flex w-full items-center gap-2 px-4 py-1 text-left text-body-m text-neutral-1 hover:bg-neutral-2/10 focus-visible:bg-neutral-2/10 focus-visible:-outline-offset-2"
              >
                <Icon className="size-6" />
                {label}
              </button>
            ))}
          </div>
        </>
      )}
      {/* Portalled to <body> so the modal is not announced as part of the card
          or a list-view table cell, and no ancestor's transform or overflow can
          clip its fixed overlay. */}
      {dialog !== null &&
        createPortal(
          dialog === 'edit' ? (
            <EditTaskModal task={task} onClose={closeDialog} />
          ) : (
            <DeleteTaskDialog task={task} onClose={closeDialog} />
          ),
          document.body,
        )}
    </div>
  )
}
