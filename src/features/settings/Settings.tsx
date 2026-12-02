import { useState, type ReactNode } from 'react'
import avatarUrl from '@/assets/avatar.png'
import { avatarSrc } from '@/lib/avatar'
import { useProfile } from '@/lib/profile'
import { useDocumentTitle } from '@/app/use-document-title'
import { QueryErrorAlert } from '@/components/ui/QueryErrorAlert'
import { ThemeSettings } from '@/features/settings/ThemeSettings'
import type { ProfileQuery, UserType } from '@/graphql/generated/graphql'

const DATE_FORMAT = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  day: 'numeric',
  year: 'numeric',
})

/**
 * A machine-readable `<time>` for an API timestamp. A malformed value would
 * otherwise print "Invalid Date", so it renders a plain "Unknown" instead.
 */
function ProfileDate({ iso }: { iso: string }) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return <>Unknown</>
  return <time dateTime={iso}>{DATE_FORMAT.format(date)}</time>
}

/** Exhaustive, so a new `UserType` from codegen fails to compile until labelled. */
const USER_TYPE_LABELS: Record<UserType, string> = {
  ADMIN: 'Admin',
  CANDIDATE: 'Candidate',
}

/**
 * The API can add a user type before codegen is rerun; show its raw value
 * rather than an empty badge.
 */
function userTypeLabel(type: UserType): string {
  const labels: Partial<Record<string, string>> = USER_TYPE_LABELS
  return labels[type] ?? type
}

function ProfileSkeleton() {
  return (
    <>
      <p role="status" className="sr-only">
        Loading your profile…
      </p>
      <div aria-hidden="true" className="flex max-w-2xl flex-col gap-6 rounded-lg bg-neutral-4 p-6">
        <div className="flex items-center gap-4">
          <div className="size-16 shrink-0 animate-pulse rounded-full bg-neutral-3" />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <div className="h-6 w-48 max-w-full animate-pulse rounded bg-neutral-3" />
            <div className="h-4 w-64 max-w-full animate-pulse rounded bg-neutral-3" />
          </div>
        </div>
        <div className="h-32 animate-pulse rounded bg-neutral-3" />
      </div>
    </>
  )
}

interface ProfileFieldProps {
  label: string
  children: ReactNode
  /** Dims the value, for placeholders such as an unset field. */
  muted?: boolean
}

function ProfileField({ label, children, muted = false }: ProfileFieldProps) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-body-s text-neutral-2">{label}</dt>
      <dd className={`text-body-m wrap-anywhere ${muted ? 'text-neutral-2' : 'text-neutral-1'}`}>
        {children}
      </dd>
    </div>
  )
}

/** The user's avatar, falling back to the bundled placeholder if `src` fails to load. */
function ProfileAvatar({ src }: { src: string }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  return (
    <img
      className="size-16 shrink-0 rounded-full"
      src={failedSrc === src ? avatarUrl : src}
      alt=""
      onError={() => {
        if (src !== avatarUrl) setFailedSrc(src)
      }}
    />
  )
}

function ProfileCard({ user }: { user: ProfileQuery['profile'] }) {
  const fullName = user.fullName.trim()
  return (
    <section
      aria-label="Profile"
      className="flex max-w-2xl flex-col gap-6 rounded-lg bg-neutral-4 p-6"
    >
      <div className="flex items-center gap-4">
        <ProfileAvatar src={avatarSrc(user.avatar) ?? avatarUrl} />
        <div className="min-w-0">
          {/* A blank name would leave an empty heading; the email still identifies the account. */}
          <h2 className="truncate text-body-xl font-semibold text-neutral-1">
            {fullName || user.email}
          </h2>
          <p className="truncate text-body-m text-neutral-2">{user.email}</p>
        </div>
      </div>
      <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
        <ProfileField label="Full name" muted={!fullName}>
          {fullName || 'Not set'}
        </ProfileField>
        <ProfileField label="Email">{user.email}</ProfileField>
        <ProfileField label="Type">
          <span className="rounded bg-neutral-2/10 px-4 py-1 font-semibold">
            {userTypeLabel(user.type)}
          </span>
        </ProfileField>
        <ProfileField label="Position" muted>
          Not provided by the API
        </ProfileField>
        <ProfileField label="Created at">
          <ProfileDate iso={user.createdAt} />
        </ProfileField>
        <ProfileField label="Updated at">
          <ProfileDate iso={user.updatedAt} />
        </ProfileField>
      </dl>
    </section>
  )
}

export function Settings() {
  useDocumentTitle('Settings')
  const profile = useProfile()

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-body-xl font-semibold text-neutral-1">Settings</h1>
      {profile.isPending && <ProfileSkeleton />}
      {/* A failed background refetch keeps the cached card; only a failed first
          load has nothing to show and needs the alert. */}
      {profile.isLoadingError && (
        <QueryErrorAlert
          message="Something went wrong while loading your profile."
          retrying={profile.isFetching}
          onRetry={() => {
            void profile.refetch()
          }}
        />
      )}
      {profile.data !== undefined && <ProfileCard user={profile.data.profile} />}
      <ThemeSettings />
    </div>
  )
}
