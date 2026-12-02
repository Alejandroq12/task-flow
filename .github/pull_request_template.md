## What and why

<!-- What changes for the user or the codebase, and why it is needed. Link the issue if there is one. -->

## How it was checked

<!-- Tests added or updated, and anything verified by hand in a browser. Add screenshots for visual changes. -->

## Checklist

- [ ] `npm run check` passes (format, lint, typecheck, tests)
- [ ] New behaviour is covered by tests that query by role or accessible name
- [ ] Keyboard-only use works and focus stays visible (see the README's Keyboard Shortcuts section)
- [ ] Changed a query or mutation? Ran `npm run codegen` and committed `src/graphql/generated/`
- [ ] Changed `api/` or `vercel.json`? The proxy guards and headers listed in the README's Deploying section still match
- [ ] README updated if setup, behaviour or a documented decision changed
