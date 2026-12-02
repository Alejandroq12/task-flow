import { useEffect, useId, useRef, useState, type ComponentType, type KeyboardEvent } from 'react'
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
    const target = items[next[event.key] ?? -1]
    if (target === undefined) return
    event.preventDefault()
    target.focus()
  }

  const openDialog = (which: DialogName) => {
    setMenuOpen(false)
    setDialog(which)
  }

  const closeDialog = () => {
    setDialog(null)
    triggerRef.current?.focus()
  }

  return (
    <div
      className="relative shrink-0"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !menuOpen) return
        // The focused menu item unmounts with the menu; send focus back to the
        // trigger so keyboard users are not dropped at the top of the page.
        setMenuOpen(false)
        triggerRef.current?.focus()
      }}
    >
      <button
        ref={triggerRef}
        id={triggerId}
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
        className="flex size-8 items-center justify-center rounded text-neutral-2"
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
              setMenuOpen(false)
            }}
            className="fixed inset-0 z-10 cursor-default"
          />
          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            aria-labelledby={triggerId}
            onKeyDown={moveFocus}
            className="absolute top-full right-0 z-20 mt-1 flex w-max flex-col rounded-lg border border-neutral-2 bg-neutral-3 py-2 shadow-drop-large"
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
