# Security Policy

## Reporting a vulnerability

Please do not open a public issue for a security problem. Report it privately through GitHub's private vulnerability reporting instead: open the repository's **Security** tab and choose **Report a vulnerability** (or go straight to <https://github.com/Alejandroq12/task-flow/security/advisories/new>).

Include what an attacker could do, the steps or request that show it, and the commit or deployment you tested. The conversation, and the fix, stay in that private advisory until the fix is deployed.

## Scope

Only the latest commit on `dev` and the live deployment are supported; there are no maintained older releases.

Most interesting is the `/graphql` proxy (`api/_lib/proxy.ts`), which holds the API token server-side. Its guards and the risk it deliberately accepts are described in the README under [Deploying (Vercel)](../README.md#deploying-vercel). In short, it is not a finding that:

- a script setting its own `Origin` header can run the app's own allowlisted operations with the shared token, within the per-IP mutation limit;
- the rate limit is per function instance and resets on a cold start.

Anything that gets past those guards is in scope: reaching the API with an operation that is not one of the app's own, reading the token, making the proxy call another host, or injecting script into the app.
