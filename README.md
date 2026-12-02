# Task Flow: Task Management App

![Task Flow running on desktop, laptop, tablet, and phone](src/assets/readme/readme.png)

Task Flow is a complete task management app built on a GraphQL API. You can browse, create, update, and organize tasks on a kanban-style dashboard.

**Contents:** [Live Demo](#live-demo) · [Tech Stack](#tech-stack) · [Setup](#setup--running-locally) · [Project Structure](#project-structure) · [Testing](#testing) · [Rationale](#rationale--decisions) · [What's Implemented](#whats-implemented) · [Bonus Points](#bonus-points) · [Accessibility](#accessibility) · [Keyboard Shortcuts](#keyboard-shortcuts) · [Additional Notes](#additional-notes)

## Live Demo

The app is deployed on Vercel: **[Task Flow](https://task-flow-iota-lime.vercel.app/)**

## Tech Stack

- **Framework:** React 19 + TypeScript (strict)
- **Build tool:** Vite 8
- **Routing:** React Router 8 (`createBrowserRouter`)
- **Styling:** Tailwind CSS v4 with design tokens that mirror the Figma design system
- **Data:** TanStack Query + graphql-request, with GraphQL Code Generator for end-to-end typed operations
- **Testing:** Vitest + React Testing Library + user-event, in jsdom (see [Testing](#testing))
- **Linting/Formatting:** ESLint (flat config, typescript-eslint type-checked) + Prettier
- **CI/CD:** GitHub Actions for CI (format check, lint, typecheck, tests with coverage, and build on every PR and every push to `main`/`dev`) + Vercel Git integration for CD (auto-deploy on merge, preview deployment per PR)

## Setup & Running Locally

You need Node 24.14.1 or newer with npm 11.10.0 or newer (the `engines` field in `package.json`; `.nvmrc` selects Node 24 for nvm and CI). The floor comes from `.npmrc`'s `min-release-age=7`, which makes npm refuse package versions published less than seven days ago, a guard against freshly hijacked releases. npm only understands that setting from 11.10.0, and 24.14.1 is the first Node 24 release that bundles such an npm.

```bash
git clone https://github.com/Alejandroq12/task-flow.git
cd task-flow
npm install
cp .env.example .env.local   # then fill in the API URL and access token from the challenge instructions
npm run dev
```

The app runs at `http://localhost:5173`. That's the whole setup.

### Environment variables

| Variable    | Description                                             |
| ----------- | ------------------------------------------------------- |
| `API_URL`   | GraphQL endpoint of the project API                     |
| `API_TOKEN` | Personal access token (attached server-side, see below) |

Real values live in `.env.local`, which is gitignored. Never commit tokens. If either variable is missing, or `API_URL` is not a valid `https` URL, `npm run dev` and `npm run preview` stop at startup with a message naming the problem instead of serving an app whose every request fails. `npm run codegen` needs both variables too. `.env.example` ships placeholders for both on purpose: the repo is public, the endpoint is internal to the challenge, and anyone who needs it already has it from the instructions.

> **Security note:** the token is deliberately not `VITE_`-prefixed. Vite inlines `VITE_*` variables into the public JS bundle, where anyone can extract them. Instead, the app calls the relative path `/graphql`, and a server-side proxy forwards that to the real API, attaching the `Authorization` header in Node. The token never reaches the browser. The proxy is a single handler (`api/_lib/proxy.ts`) shared by the Vite dev and preview servers (wired up in `vite.config.ts`) and the deployed Vercel function, so every environment applies the same guards (see [Deploying](#deploying-vercel)). `API_URL` must be `https`, checked when the dev or preview server starts and again on every proxied request, so the token never travels over plaintext. The only exception is a loopback URL (`localhost`, `127.0.0.1`, `[::1]`) in local development, for mock servers; the deployed function never allows it.

### Deploying (Vercel)

The static bundle holds no API URL or token, so the deployment carries its own Node-side proxy. `api/graphql.ts` is a Vercel serverless function that forwards `POST /api/graphql` to the real API with the Bearer header attached server-side. `vercel.json` rewrites `/graphql` to it (so the client code is identical in every environment) and falls back to `index.html` for client-side routes. It also gives Vite's content-hashed `/assets/*` files a one-year immutable cache and sets security headers on every response: a strict Content-Security-Policy (same-origin scripts and API calls only), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, a `strict-origin-when-cross-origin` referrer policy, `Cross-Origin-Opener-Policy: same-origin`, and a `Permissions-Policy` that switches off the camera, microphone, geolocation, payment, USB and Topics APIs the app never uses. Setup: add `API_URL` and `API_TOKEN` (same names as `.env.local`) under Project → Settings → Environment Variables, then redeploy.

**Accepted risk for this challenge:** the proxy is hardened but not authenticated. Before forwarding anything it requires a `POST`, a same-origin `Origin` header, an `application/json` body of at most 16 KiB holding a single `{ query, variables, operationName }` object, and a query that matches, up to formatting, one of the app's own operations. That allowlist is built from the committed codegen output, so introspection, extra fields and aliased batches are refused, and it follows the client automatically after `npm run codegen`. What goes upstream is the app's own copy of the matched document, never the caller's text, and a body that is not valid UTF-8 is refused rather than patched up. The token-bearing call goes to `API_URL` or nowhere: an upstream redirect is treated as a failure instead of being followed. The query is parsed with a 1,000-token cap, so hostile input can't make the parser expensive. Upstream calls time out after 8 seconds (below the function's 10-second `maxDuration`, pinned in `vercel.json`, so the client still gets a GraphQL error rather than a platform one) and are cancelled as soon as the browser disconnects, an upstream reply larger than 4 MiB is cut off with a GraphQL error before Vercel's own response limit is hit, failures come back as GraphQL-shaped errors, an upstream reply is relayed only when its content type really is JSON (`application/json` or a `+json` type, not look-alikes such as `application/jsonp`), an upstream 429 or 503 keeps its `Retry-After` header, responses are sent with `Cache-Control: no-store`, a relayed reply carries a `Server-Timing: upstream;dur=…` entry that shows the API round trip in the browser's network panel without revealing the upstream URL, and every refused request is logged as one JSON line naming the reason, as is an upstream 401, 403, 429 or 5xx, since every user shares the one token and those need someone to act. The deployed function also caps mutations at 30 per client IP per minute (IPv6 clients are counted per /64 network, so rotating addresses within one connection does not reset the count), answering a burst past that with a GraphQL-shaped 429 and a `Retry-After` header. That cap is best-effort: it lives in memory, so each warm function instance counts separately and a cold start resets it. What the proxy still lacks is caller authentication: a script that sets its own `Origin` header can run the app's operations with the shared token, within that cap. That's fine for a graded demo holding a scoped challenge token, not for production.

### Available scripts

```bash
npm run dev           # start dev server (with the /graphql proxy)
npm run build         # typecheck + production build
npm run lint          # run ESLint
npm run lint:fix      # apply ESLint's automatic fixes
npm run typecheck     # run tsc -b (project references)
npm test              # run unit tests once (vitest)
npm run test:watch    # run tests in watch mode
npm run test:coverage # run tests once with a V8 coverage report
npm run format        # format with Prettier
npm run format:check  # verify formatting (used in CI)
npm run check         # format check, lint, typecheck and tests in one go
npm run codegen       # generate typed GraphQL operations from the API schema
npm run preview       # serve the production build locally (same proxy)
```

> **Note on `npm run codegen`:** you don't need it after cloning. The generated GraphQL code is committed (`src/graphql/generated/`) so the app typechecks, builds, and runs on what's already in the repo. Run it only when you change a query or mutation, or when the API schema itself changes, and it needs both environment variables set. Don't skip it after editing an operation: the proxy's allowlist is built from that generated code, so a changed query that wasn't regenerated is rejected with a 403.

## Project Structure

```text
api/            # Vercel serverless function: the guarded /graphql proxy
  _lib/         #   proxy handler shared with the Vite dev/preview servers + tests
public/         # static files served as-is (favicon, web manifest, pre-paint theme script)
src/
  app/          # App shell: router, route-level pages (NotFound, RouteError, lazy-page fallback and download-failure boundary), document title
  assets/       # bundled images (logo, avatar fallback); readme/ holds README art only
  components/
    layout/     # Structural components (Layout, Sidebar, Header, notifications bell, shortcuts dialog and keyboard shortcuts)
    ui/         # Shared, reusable UI (error boundary, alerts, toasts, dialog focus and focus fallback)
  features/     # Feature modules: components/hooks/types owned by one feature
    tasks/      #   dashboard, task cards, task mutations
    settings/   #   user profile page and theme picker
  graphql/
    generated/  # created by `npm run codegen` (do not edit by hand)
  lib/          # cross-cutting setup (GraphQL client, QueryClient, profile query, theme, dates, avatars)
  test/         # test setup and resets, API fixtures, render, query and matchMedia helpers
```

## Testing

Vitest runs every `*.test.ts(x)` file, each one sitting next to the module it covers. Component tests use React Testing Library with `user-event` and query by role and accessible name, the way a keyboard or screen reader user finds things, so a passing test also says the markup is accessible. They run in jsdom; the proxy tests under `api/` opt into Vitest's Node environment instead.

No test talks to the network. Tests replace the GraphQL client with `vi.mock('@/lib/graphql-client', …)` and answer it with the shared helpers in `src/test/`:

- `fixtures.ts`: `mockApiResponses()` answers the profile, users and tasks queries with fixture data (dated relative to today, so due-date colors stay meaningful; `makeFixtureTasks({ Twitter: { status: 'DONE' } })` varies a task by name), and `requestVariables(document)` returns what each request for a document was sent, e.g. the filter input of every tasks query. `answerRequest(document, answer)` stubs one operation (typically a mutation) from its variables and leaves every other request to the fixtures; any request nobody answers is rejected with an error naming its operation, rather than getting data of the wrong shape.
- `render.ts`: `renderWithProviders(ui, options)` mounts a page inside the same providers as `main.tsx` (a fresh QueryClient, notifications and an in-memory router, plus the grid/list context when asked for), under StrictMode like the app, and returns a `user-event` instance with the router and client. Under fake timers, pass `userOptions: { advanceTimers }` so `user.*` calls can move the clock.
- `query.ts`: `createTestQueryClient()` and `createQueryWrapper()` for hook tests, with retries off so failure cases settle at once.
- `match-media.ts`: jsdom has no `matchMedia`; `stubMatchMedia(true | false | (query) => boolean)` provides one whose answer `setMatches()` can flip, firing `change` only on the queries whose result changed, for theme and breakpoint tests.
- `setup.ts` (loaded before every test file): registers the jest-dom matchers and, after each test, unmounts what it rendered, switches back to real timers, removes stubbed globals and env vars, puts TanStack Query back online, empties local and session storage and removes the applied theme from `<html>`, so no test inherits another's frozen clock, stubbed `matchMedia`, offline state, saved layout, theme or collapsed columns.

`npm run test:coverage` prints V8 coverage per file. CI runs the suite that way, adds the totals to the run summary and uploads the browsable HTML report as the `coverage-report` artifact.

## Rationale & Decisions

**Why this folder structure?**

Feature-based instead of type-based. Everything a feature owns (components, hooks, types) lives in its own folder, so `features/tasks` could keep growing with cards, modals, menus, the date picker, and filters without me hunting through a global `components/` pile. A piece moves to `components/ui` when a second feature actually needs it, not before. Features never import from each other, and `components/` and `lib/` never import a feature; ESLint enforces both rules (`no-restricted-imports` in `eslint.config.js`), and since every import between folders must go through the `@/` alias, a `../../features/…` path can't sidestep them. The only inbound edges into a feature are the router, its tests, and the shared test fixtures in `src/test/`. Deleting a feature means removing its folder plus its route entry, and nothing else in the app would notice. The payoff is a boring dependency graph, which is exactly what I want in a codebase.

**Why this styling solution?**

Tailwind CSS v4 with `@theme` tokens named after the Figma color styles. The important decision isn't Tailwind itself but what I removed: I cleared the stock color, text, shadow, inset-shadow, and tracking namespaces, so a class like `text-red-500` doesn't exist in this project. In those namespaces, the only utilities that compile are the ones generated from the design system tokens. Layout utilities like `flex` and `p-4` stay stock, and arbitrary values like `bg-[#fff]` could still slip through, which is why those count as review findings. The build enforces most of the visual side of design fidelity instead of leaving it for a reviewer to catch, and it keeps the Figma-to-code mapping literal: the mockup says Neutral 4, the class says `bg-neutral-4`.

**Why this data-fetching approach?**

TanStack Query + graphql-request + GraphQL Code Generator. Apollo was the obvious candidate and I looked at it first, but its centerpiece is a normalized cache, and this app doesn't have the problem that solves: there's one main query and a handful of mutations. What I actually needed was server-state management: caching, loading and error states, retries, and cache invalidation after a mutation. That's exactly TanStack Query's job, and it does it with far less API surface. Underneath it, graphql-request is a small typed fetcher, and codegen generates TypeScript types straight from the API schema, so a query result is typed end to end without hand-written interfaces that could drift from reality.

The tradeoff I accepted: with no normalized cache, updates work by invalidate-and-refetch instead of surgical cache writes. That costs an extra round trip after each mutation, and it still depends on invalidating the right query keys. But with one main query there's only one key family to get right, and the server stays the single source of truth instead of a hand-maintained cache that can drift from it. The exceptions are a few surgical writes. An edit is applied optimistically: the card shows the new values as soon as Update is pressed (and while the save waits offline), with a new assignee's name and avatar taken from the cached user list. Task refetches in flight are cancelled first so a stale one can't overwrite it, and if the save fails only the fields this edit changed are put back, keeping anything someone else changed meanwhile. Once the server confirms, a deleted task is filtered out of every cached task list and an edited task's saved fields are merged into it, so the card disappears or settles without waiting for the refetch. The refetch still runs to reconcile, for instance to drop an edited task that no longer matches the active filters.

**What I'd do differently with more time:**

Drag and drop between columns is the feature I most wanted to reach. The groundwork is already in place: the API's `position` field is a `Float` precisely so a card can drop between two others without renumbering the whole column, and the create/update flows already send it. But doing drag and drop accessibly (keyboard support, screen reader announcements) deserves more than a rushed afternoon.

I'd also extend optimistic updates beyond edits: a create or delete still waits for the server before the board changes (a create then waits for the refetch too), which keeps the UI honest with the server but feels one round trip slower than it could be. On testing: near the deadline I made a deliberate call: no new tests, keep the existing suite green in CI, and verify every new feature in a real browser instead. That was the right trade under the clock, and the debt has since been paid down: the proxy guards, URL filter parsing, due-date rules, notifications, dialogs, menus and task views all have Vitest coverage. What's still missing is end-to-end coverage (for example Playwright) of the full create, edit and delete flows against a real browser, which jsdom-based tests can't give.

## What's Implemented

- [x] Initial setup: folder structure, routing, styles solution, linting/formatting, error boundary, tests, CI
- [x] Dashboard UI (static): sidebar with mobile drawer, header, toolbar, five status columns, task cards
- [x] API connection: the app fetches tasks into their status columns, with a loading skeleton, a failure alert with retry, and an empty state
- [x] Create task: the + buttons open a Figma-matched modal (a full-screen page on mobile, a floating panel on desktop) with custom estimate, assignee, and tag menus, plus per-breakpoint date pickers. Submitting calls createTask, invalidates the cache, and handles errors
- [x] Update task: Edit lives in the card/list options menu and reuses the shared TaskForm with all six required editable fields (name, due date, position, status, tags, estimate) plus assignee. Only the fields the user changed are sent, so an edit leaves every untouched field as the server has it, even if someone else changed it meanwhile, and an update with nothing changed simply closes the form. Success and failure both trigger notifications
- [x] Delete task: the options menu opens a 'Delete Task?' confirmation, which calls deleteTask by id. Success and failure both trigger notifications
- [x] View toggle & My Task: grid and list layouts on both views (the list is the mockup's grouped table with due-date row indicators), switched by the toolbar icons on desktop and the Dashboard/Task tabs on mobile. My Task filters to tasks assigned to the logged-in user via the profile query
- [x] Search & filter: the header search and five filter chips (status, estimate, tags, due date, owner) live in URL search params, combine freely, and show a dedicated empty-results state when nothing matches. Each active chip has its own × to remove it, one action clears every filter at once, and a sixth chip sorts the tasks within each column
- [x] User settings page: reached from a Settings sidebar item and by clicking the header avatar. The sidebar item shares the NavLink anatomy of Dashboard and My Task, and the design system documents its SidebarItem as an abstract component, which sanctions adding a third item. /settings renders the profile query (full name, email, type chip, created/updated dates) in an invented card design built from the app's own tokens. The requirement's Position field doesn't exist on the API's User type (verified by introspection), so the row says so instead of fabricating a value

## Bonus Points

- **Total count of tasks by column:** board column headers and list group headers both carry live counts.
- **Layout toggle (columns ↔ list):** the desktop icon switcher and the mobile Dashboard/Task tabs drive one shared selection that survives navigation between Dashboard and My Task and window resizes. It is also saved in `localStorage`, so a reload or a new tab opens in the layout you last picked (the grid on a first visit, or when storage is blocked).
- **Collapsible columns and groups:** each board column and list group can be folded down to its header and count. The choice is shared by both layouts and kept per tab in session storage, so it survives a layout switch, a page change and a reload. A folded section reopens on its own when a task you just created lands in it.
- **Due-date colors:** red once the due day has passed, amber from today through two days out, green after that. Days are counted on the local calendar, so a task due tonight is amber all day rather than turning red at an arbitrary hour. Done and cancelled tasks keep their date but always show green, since nothing is left to do before it. Because the color alone carries the urgency, screen readers also hear "overdue" or "due soon" after the date. One rule (`taskDueInfo` in `task-display.ts`) drives the card date chips, the list view's row indicators, and the list date text. The mockup shows only the red/neutral chip states; the requirement asks for three colors, and requirements outrank mockups.
- **Add-task animation:** every board card plays a short fade-rise (`animate-card-in`) when it first mounts. That happens on the initial load, when switching back to the board layout, when a filter change brings a card into the results, and when an edit moves a card to another column (it remounts under the new column). After a create, the board refetches and React reconciles the cards by task id, so the cards already on screen stay mounted and only the new one animates. That card is also brought into view with `scrollIntoView({ block: 'center', inline: 'nearest' })`: its column and the page scroll so the card sits as close to the vertical middle as they can, while the horizontally scrolling board moves sideways only as far as needed to show it. No `behavior` is passed and no CSS `scroll-behavior` is set, so it is an instant jump, not a smooth scroll, whatever the motion preference. To catch the eye once it gets there, the new card is outlined in the primary red for two seconds. The list layout has no entrance animation, but its new row is brought into view and outlined the same way. Under reduced-motion preferences, a global CSS rule cuts every animation and transition to near-zero, so the cards simply appear.

## Accessibility

- **Keyboard focus is always visible.** Every element focused from the keyboard gets the same 2px blue `:focus-visible` ring (`--color-sg-focused`), defined once in `src/index.css`.
- **Dialogs behave like dialogs.** The create/edit form, the delete confirmation and the shortcuts list are `aria-modal` dialogs that keep focus inside themselves (Tab cycles within, and focus that lands outside, say after a click on the page behind, is pulled back), close on Escape, and hand focus back to the control that opened them (`use-dialog-focus.ts`). With two open at once, only the newest holds focus and answers Escape. An edit or delete dialog also survives a refetch that moves its task to another column or removes it (someone else changed it), so unsaved edits are not lost; on close, focus goes to the task's options button wherever it now sits, or to a neighbour if the task is gone.
- **Status changes are announced.** Success toasts sit in a polite live region, and the bell's label carries the unread count. While a new filter loads, the previous results are marked `aria-busy`; once the new ones arrive, screen readers hear how many tasks match, and Clear filters says "Filters cleared" rather than leaving only the focus move to speak for it. Removing one chip's filter with its × is confirmed the same way ("Status filter removed", "Sort order reset"), since the chip keeps focus and its new label is not re-read. The mobile date picker reads the day you staged in full ("Friday, August 7, 2026") rather than its abbreviated headline. A retry that fails again adds "The retry did not work." to the error alert, so it is heard even when the message itself is unchanged. Losing and regaining the connection are announced too.
- **Visual shorthand has a text equivalent.** Column counts read as "3 tasks" rather than "(03)", due-date chips are prefixed with "Due" for screen readers, and the active sidebar item is exposed with `aria-current="page"`.
- **Every page can be skipped to and is announced.** The first Tab stop is a "Skip to main content" link, the header search is a `search` landmark, and after a client-side navigation the new page's title is read out, as a full page load would be, even when it repeats the previous page's title. Each page sets its own tab title.
- **Widgets follow the ARIA patterns.** Menus and pickers move focus with the arrow keys and type-ahead, the date picker is a labelled grid with a single Tab stop, the mobile drawer is a modal dialog while open, with Tab kept inside it and its own Close button (a modal hides the backdrop from screen readers), and Tab likewise cycles within the mobile due-date filter dialog (see [Keyboard Shortcuts](#keyboard-shortcuts)).
- **Forms explain themselves.** A blocked submit marks the invalid fields with `aria-invalid`, outlines them (the estimate and due-date pickers included) and moves focus to the first one; the list of problems under the fields is an error summary whose every entry jumps to its field. A failed save is reported in an inline alert inside the dialog. While a save is on its way the form holds still (fields read-only, pickers closed), so nothing typed meanwhile is silently dropped when it closes. Unsaved edits are never dropped silently: closing the form asks first, and reloading or closing the tab triggers the browser's leave-page confirmation.
- **Forced colors keep their edges.** In Windows High Contrast and other forced-colors modes, which drop backgrounds and shadows, toasts and the error panel keep a visible border drawn in the system text color.
- **Reduced motion is respected.** With `prefers-reduced-motion: reduce`, a global rule shortens every animation and transition to near-zero, so card entrances and the loading fade happen instantly.

## Keyboard Shortcuts

Press `?` anywhere, or the Keyboard shortcuts button at the foot of the desktop sidebar, to list the page-wide shortcuts in a dialog. Single-key shortcuts stand down while you type in a text field, while Ctrl, Alt or Cmd is held, and while a dialog is open, so they never steal a keystroke meant for something else. Controls that take no typed text (a checkbox, a radio such as the theme picker, a button) leave them working.

- `/` focuses the task search (and expands it first on mobile).
- `N` opens the create-task dialog on Dashboard and My Task.
- `G` then `D`, `M` or `S` goes to Dashboard, My Task or Settings. Press the two keys one after the other; any other key, or a pause of more than 1.5 seconds, cancels the sequence. Inside an open menu or filter panel, letters belong to its type-ahead, so `N` and the `G` sequences stand down there.
- `?` opens the shortcuts dialog.
- `F8` moves focus to the newest toast, which then stays up until you leave it; closing the last toast returns focus to where you were. It does nothing while no toast is showing.
- `Esc` closes the open dialog, menu, filter panel, notification panel, mobile drawer or mobile search, and dismisses a focused toast. In the task form it peels back one layer at a time: an open picker first, then the form itself, which asks before discarding unsaved changes.
- `Ctrl+Enter` (`Cmd+Enter` on macOS) saves the task form from any of its controls; plain `Enter` saves from the title field.

Inside the widgets:

- **Menus** (filter chips, form pickers, task options): arrow keys, `Home` and `End` move between options, and typing jumps to the option that starts with the typed letters. A space typed mid-search joins it, so "Sam L" can tell two users named Sam apart; a space on its own still picks the focused option. Filter chips, form pickers and a card's options button also open with `ArrowDown` or `ArrowUp`, not only `Enter` or `Space`: a chip or picker then focuses the current choice (a chip with nothing chosen lands on its first or last option), and the options menu lands on its first item (`ArrowDown`) or its last (`ArrowUp`). On a chip or picker whose panel is already open, say after `Shift+Tab` back to it, the arrows return focus into the panel. The due-date chip only opens, since its calendar takes focus itself.
- **Date picker:** the arrow keys move by day and week, `Home` and `End` go to the edges of the week, and `PageUp`/`PageDown` change the month (with `Shift`, the year), never past the allowed range.

## Additional Notes

- **Generated GraphQL code is committed on purpose.** `src/graphql/generated/` (the output of `npm run codegen`) is checked into git so CI can typecheck and build without holding the API token. Regenerate after changing any query or mutation, or when the API schema changes; never edit it by hand.
- **Quality gates are CI-enforced, not hook-enforced.** The repo deliberately has no git hooks (husky/lint-staged). CI runs format check, lint, typecheck, tests, and build on every PR and every push to `main`/`dev`, each one even when an earlier gate failed, so a single run lists every problem; `npm run check` runs the same gates (all but the build) locally on demand. Beyond style, lint guards the architecture: the folder boundaries above, the `@/` alias for cross-folder imports, no test helpers in app code, no app code in the `api/` function other than the generated operations, named exports only, and no leftover `.only` on a test. Each run's summary page also shows the coverage totals and the raw and gzip size of every built asset. Hooks can be added later if commit-time enforcement proves necessary.
- **The settings Position row says "Not provided by the API".** The requirement lists Position among the user fields, but the User type has no such field (introspection: fullName, email, type, avatar, createdAt, updatedAt). The row still renders so the requirement's shape is visible, with an honest value instead of an invented one.
- **Filter state lives in the URL.** Search and filters are search params (`q`, `status`, `estimate`, comma-separated `tags`, `due` as `YYYY-MM-DD`, `owner`), not component state, so filtered views are shareable, bookmarkable, and survive reloads. So is the sort chip's choice (`sort` as `due`, `name`, `points` or `newest`), which reorders the tasks inside each column or group on the client; without it, they keep their stored `position` order. Unknown or malformed values in a hand-edited URL are ignored rather than sent to the API. Search-param changes don't remount the page (the error boundary keys on pathname only). Three observed API behaviors are documented here instead of papered over. Name matching is a **case-sensitive** substring (verified: `icket` matches `Ticket5`, `ticket` does not). `dueDate` filters by **exact timestamp** equality; this app writes all due dates at noon UTC, so day-level filtering works for tasks it created. `ownerId` is accepted but **ignored by the server** (a nonexistent id returns the full task list); the param is still sent as required, and the owner filter also applies client-side against the task's `creator.id`, so the control does what it says.
- **Tag labels derive from the API enum.** The mockups show sample tag texts that contradict each other across surfaces: the same tag renders "IOS APP" on cards but "IOS" in the tag menu, "ANDROID" on cards but "Android App" in the menu. Since the API's TaskTag enum is the real domain, labels derive from the enum values (IOS, ANDROID, REACT, NODE JS, RAILS) and are identical everywhere.
- **List group-header hover icons are omitted.** One mockup group header shows +/… icons; they have no behavior behind them (non-working UI).
- **List rows have an actions column the mockup lacks.** The requirement ties update/delete to the options icon, and a list-only user would otherwise have no way to reach them. The requirement wins over the drawing, so each row ends with the same options menu the cards use.
- **List-view row borders follow the due date.** The mockup's task table shows rows with identical dates but different left-border colors, an inconsistency the team acknowledged in Slack ("we use to have those in real projects"). Per the team's guidance that the border is a due-date indicator, the rule is the same one the cards use: overdue = red (primary), due today or within the next two days = amber (tertiary), later = green (secondary).
- **The header bell keeps the notification history.** Mutation successes and failures land in a notification center the bell opens (unread dot with an unread count for screen readers, ten-entry history with a time on each entry, marked read on open while the entries that were unread stay flagged as new until the panel closes, a Clear all action). Successes also show a short-lived toast in the bottom-right corner that dismisses itself after four seconds, holds while hovered or focused or while the browser tab is hidden, and closes early with its × button or `Esc`. At most three toasts stack, and saving the same thing twice replaces the earlier toast instead of piling up a copy, so the confirmation is visible without opening the bell. Failures don't toast: they surface as inline alerts in the dialog that caused them, where the user can retry, and in the bell. The panel and toasts have no mockup, so they reuse the app's menu anatomy and tokens.
- **Card attachment/fork/comment icons are omitted.** The Figma shows those metrics on task cards, but the API's Task type exposes no fields for them. Mentor guidance says not to expose non-working UI, so the icons stay out until the schema provides the data.
- **Failures stay contained and recoverable.** A page that throws while rendering is caught by an error boundary inside the layout, so the sidebar and header keep working; the page offers Try again (render it once more) and Reload page, and navigating elsewhere clears it (the boundary is keyed on the pathname). If the crash took the focused control with it, keyboard focus lands on Try again instead of being lost on the page body. Errors the router hits outside that boundary land on a styled route-error page that names the HTTP status and shows the stack in development builds. When a code-split page fails to download (a tab left open across a deploy, or one that went offline), that page says the app may have been updated and points at the reload button instead of reporting a generic crash. A failed query is first retried once, and only when a second try could pass: a network error, a 5xx, a timeout (408) or a rate limit (429). A 429 or 503 that names a wait in `Retry-After` is retried after exactly that wait, or reported straight away if it asks for more than 30 seconds, since an earlier retry would only be refused again; GraphQL errors and other 4xx answers are reported at once. A failed task load becomes an inline alert with a retry button that, like a failed save, says whether to check the connection (no answer came back) or try again later (the server answered with an error); when the retry succeeds, keyboard focus moves to the loaded results instead of falling back to the page. A failed save or delete stays in its dialog with an explanation, ready to retry.
- **Going offline is explained, not treated as an error.** TanStack Query pauses requests while the browser is offline, so the task views show a banner saying the tasks may be out of date and that saves will be sent once the connection returns; screen readers hear the drop and, later, that the app is back online. A first load made offline says it is waiting for the connection, and a save made offline keeps its dialog open, its button reading "Waiting for connection…", until it goes through. A delete confirmed offline is queued instead: its dialog says the task will be deleted once the connection returns and can be closed meanwhile, and the offline banner counts the changes still waiting to be sent. While any change is still queued, reloading or closing the tab asks for confirmation, so it is not lost with the page.
- **Light, dark or system theme.** The Figma design is dark-only, so dark stays the default; Settings adds a Light / Dark / System picker. The light palette redefines the same design tokens under `data-theme="light"`, keeping each token's role (`neutral-1` is still body text) and darkening accents that appear as text so they stay legible on light surfaces. The choice is saved in `localStorage`, followed live when the OS scheme changes under System, and synced across open tabs. `public/theme-init.js` applies it before the first paint so the page never flashes the wrong palette; it is a separate same-origin file rather than an inline script because the Content-Security-Policy only allows scripts from `'self'`.
- **Only the Settings page is code-split.** Dashboard and My Task share the board code, so splitting them would just move the same modules into a second request; Settings shares none of it, so it stays out of the first download and is fetched in the background once the browser goes idle after the first page is up (skipped when the browser asks to save data), so opening it later rarely waits. A short "Loading page…" status fades in only if the download is still slow, and a download that fails is explained inside the layout, with a reload button, while the sidebar keeps working.
- **Node 24 is a hard requirement.** `.npmrc` sets `engine-strict=true`, so `npm install` fails fast on older Node instead of warning.
- **A11y deviation from the design, flagged and recommended per mentor guidance:** the Figma's active-tab red (`primary-4`, `#da584b`) on the dark surface measures ≈3.5:1, below WCAG AA's 4.5:1 for 15px text. Following the design team's process (flag + recommend), the active label uses `primary-3` (`#e27d73`), one step up the design system's own red scale, which measures ≈4.7:1 (≈4.5:1 worst-case over the 5% gradient wash). The indicator bar stays `primary-4`: it's a non-text graphic, so the 3:1 rule applies, and it passes. The active state is also conveyed non-visually via `aria-current="page"`. The overdue date chip on cards takes the same step for the same reason: `primary-4` on its 10% red tint measured ≈3.2:1, and `primary-3`, which the list view already used for overdue dates, lifts it to ≈4.1:1. That is still short of 4.5:1 in the dark theme (the light theme's reds clear 5:1); closing the gap needs a text token that differs per theme, and the chip's "overdue" suffix for screen readers does not depend on color at all.
