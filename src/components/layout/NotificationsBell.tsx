import { useEffect, useId, useRef, useState } from 'react'
import { BellIcon } from '@/components/ui/icons'
import { useNotifications } from '@/components/ui/notifications-context'

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

export function NotificationsBell() {
  const { notifications, markAllRead, clearAll } = useNotifications()
  const [open, setOpen] = useState(false)
  const toggleRef = useRef<HTMLButtonElement>(null)
  const panelId = useId()
  const headingId = useId()
  const unreadCount = notifications.filter((item) => !item.read).length
  const hasUnread = unreadCount > 0
  // Opening the panel marks everything read at once, so remember which items
  // were unread while it is open to keep flagging them as new until it closes.
  const [newIds, setNewIds] = useState<ReadonlySet<number>>(() => new Set())
  if (open) {
    const unseen = notifications.filter((item) => !item.read && !newIds.has(item.id))
    if (unseen.length > 0) setNewIds(new Set([...newIds, ...unseen.map((item) => item.id)]))
  } else if (newIds.size > 0) {
    setNewIds(new Set())
  }

  // Anything listed while the panel is open has been seen, including
  // notifications that arrive while it is already open.
  useEffect(() => {
    if (open) markAllRead()
  }, [open, notifications, markAllRead])

  const toggle = () => {
    setOpen((current) => !current)
  }

  /** Closes the panel and keeps focus on the bell, since the panel and its
   * backdrop (either may hold focus) are about to unmount. */
  const closeAndRefocus = () => {
    setOpen(false)
    toggleRef.current?.focus()
  }

  return (
    <div
      className="relative"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) closeAndRefocus()
      }}
      onBlur={(event) => {
        // Tabbing past the bell should not leave the panel hanging open.
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
    >
      <button
        ref={toggleRef}
        type="button"
        aria-label={hasUnread ? `Notifications, ${String(unreadCount)} unread` : 'Notifications'}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={toggle}
        className="relative flex size-8 items-center justify-center text-neutral-2"
      >
        <BellIcon className="size-6" />
        {hasUnread && (
          <span className="absolute top-0.5 right-0.5 size-2 rounded-full bg-primary-4" />
        )}
      </button>
      {open && (
        <>
          <button
            type="button"
            aria-label="Close notifications"
            tabIndex={-1}
            onClick={closeAndRefocus}
            className="fixed inset-0 z-10 cursor-default"
          />
          {/* Focusable by click only, so clicking its text moves focus here
              rather than to <body>, which onBlur above would take as leaving. */}
          <div
            id={panelId}
            role="region"
            aria-labelledby={headingId}
            tabIndex={-1}
            className="absolute top-full right-0 z-20 mt-2 flex max-h-[70dvh] w-72 flex-col overflow-y-auto rounded-lg border border-neutral-2 bg-neutral-3 py-2 shadow-drop-large focus:outline-none"
          >
            <div className="flex h-8 items-center justify-between px-4">
              {/* neutral-1: neutral-2 on this panel is 3.7:1 in the dark theme,
                  and semibold 20px is not large enough text for that to pass. */}
              <h2 id={headingId} className="text-body-xl font-semibold text-neutral-1">
                Notifications
              </h2>
              {notifications.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    clearAll()
                    // The button unmounts with the list; keep focus inside the bell.
                    toggleRef.current?.focus()
                  }}
                  className="text-body-s font-semibold text-neutral-1 hover:underline"
                >
                  Clear all
                </button>
              )}
            </div>
            {/* Small text uses neutral-1: neutral-2 on this neutral-3 panel is only
                3.7:1, below WCAG AA. */}
            {notifications.length === 0 ? (
              <p className="px-4 py-2 text-body-m text-neutral-1">No notifications yet.</p>
            ) : (
              <ul>
                {notifications.map((item) => (
                  <li
                    key={item.id}
                    className={`border-l-4 px-4 py-2 text-body-m text-neutral-1 ${
                      item.tone === 'error' ? 'border-primary-4' : 'border-secondary-4'
                    }`}
                  >
                    <p>
                      <span className="sr-only">
                        {item.tone === 'error' ? 'Error: ' : 'Success: '}
                      </span>
                      {item.message}
                    </p>
                    <time
                      dateTime={new Date(item.createdAt).toISOString()}
                      className="text-body-s text-neutral-1"
                    >
                      {timeFormat.format(item.createdAt)}
                    </time>
                    {/* primary-1 rather than primary-2: the light theme darkens
                        primary-1 for text, but leaves primary-2 pale (under 2:1). */}
                    {newIds.has(item.id) && (
                      <span className="ml-2 text-body-s font-semibold text-primary-1">New</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  )
}
