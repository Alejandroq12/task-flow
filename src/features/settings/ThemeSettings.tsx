import { useId } from 'react'
import {
  setThemePreference,
  THEME_PREFERENCES,
  useAppliedTheme,
  useThemePreference,
  type ThemePreference,
} from '@/lib/theme'

const THEME_LABELS: Record<ThemePreference, string> = {
  light: 'Light',
  dark: 'Dark',
  system: 'System',
}

/** The theme picker: native radios, so arrow keys and screen readers work as expected. */
export function ThemeSettings() {
  const preference = useThemePreference()
  const applied = useAppliedTheme()
  const headingId = useId()
  const hintId = useId()

  return (
    <section
      aria-labelledby={headingId}
      className="flex max-w-2xl flex-col gap-4 rounded-lg bg-neutral-4 p-6"
    >
      <h2 id={headingId} className="text-body-xl font-semibold text-neutral-1">
        Appearance
      </h2>
      <fieldset aria-describedby={hintId} className="flex flex-col gap-2">
        <legend className="mb-2 text-body-s text-neutral-2">Theme</legend>
        <div className="flex flex-wrap gap-2">
          {THEME_PREFERENCES.map((value) => (
            <label
              key={value}
              className="flex cursor-pointer items-center gap-2 rounded px-4 py-2 text-body-m text-neutral-1 ring-1 ring-neutral-2 ring-inset has-checked:bg-primary-4/10 has-checked:ring-primary-4"
            >
              <input
                type="radio"
                name="theme"
                value={value}
                checked={preference === value}
                onChange={() => {
                  setThemePreference(value)
                }}
                className="accent-primary-4"
              />
              {THEME_LABELS[value]}
            </label>
          ))}
        </div>
        <p id={hintId} className="text-body-s text-neutral-2">
          Saved on this device. System follows your device’s light or dark setting
          {preference === 'system' && ` (${applied} right now)`}.
        </p>
      </fieldset>
    </section>
  )
}
