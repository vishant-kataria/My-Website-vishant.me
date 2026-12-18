# Server guide

Start with the [site map](../README.md). Paths below are relative to the repository root. HTTP entry points live in `api/` so Vercel can discover them. This directory contains the service and persistence code.

## Request routing

| Request | Entry point | Next stop |
| --- | --- | --- |
| Public projects, apps, tracker and studio settings | [api/website.mjs](../api/website.mjs) | [database.mjs](database.mjs) selects a scoped Neon connection. [apps.mjs](apps.mjs) handles the catalog. |
| Contact form | [api/website.mjs](../api/website.mjs) | [contact.mjs](contact.mjs) validates form data and inserts it with a dedicated role. |
| Portfolio, letters, photos and CV | [api/website.mjs](../api/website.mjs) | [portfolio.mjs](portfolio.mjs) validates requests. [portfolio-store.mjs](portfolio-store.mjs) handles storage. |
| Wallpaper requests | [studio.mjs](studio.mjs) | Published settings determine visibility. [asset-store.mjs](asset-store.mjs) reads Azure variants. Older database-backed wallpaper records still have a read path. |
| Owner actions under `/projects/api/` | [api/project-admin.mjs](../api/project-admin.mjs) | [auth/admin.mjs](auth/admin.mjs) dispatches actions after [owner-session.mjs](auth/owner-session.mjs) checks the request. |
| Scheduled cleanup | [api/project-cleanup.mjs](../api/project-cleanup.mjs) | A separate cron route uses a bearer secret. Keep this rewrite before the general owner route. |

Read [vercel.json](../vercel.json) for production rewrites and response headers. The [local server](../scripts/local-server.mjs) implements its own dispatch. For example, publishing a portfolio goes through the owner API, while a visitor reads the published document through `POST /api/portfolio`. Public POST endpoints can require same-origin JSON even for reads.

## Configuration

Use private environment files locally and deployment secrets on Vercel. The [database guide](permissions/README.md) lists grants, service setup and the isolated demo. Apply migrations deliberately. Several scripts create objects once and will fail if reapplied.

| Variable | Purpose |
| --- | --- |
| `PROJECTS_READ_DATABASE_URL` | Published project, app, studio and portfolio access, including the restricted guestbook function |
| `PROJECTS_DATABASE_URL` | Owner session, publishing, moderation and project management |
| `DATABASE_URL`, `CONTACT_DATABASE_URL` | Tracker and contact form respectively |
| `PROJECTS_ADMIN_SCRYPT`, `PROJECTS_ADMIN_MFA` | Password verifier and second-factor configuration. See [owner activation](../docs/ARCHITECTURE.md#owner-mfa-activation). |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Guestbook challenge and server verification |
| `ASSET_SERVICE_KEY` | Authenticated server access to the [Azure image service](../infra/assets/service.mjs) |
| `CRON_SECRET` | Scheduled owner cleanup |

## Where to debug

- **Draft differs from public page** — check the publication revision, section visibility and story draft flags. Demo storage in [portfolio-demo.mjs](portfolio-demo.mjs) is separate from Neon.
- **Image missing** — check visibility before testing the image service. Verify the requested variant, tunnel and service status. Keep the asset key on the server.
- **Sign-in fails** — check origin, session expiry and MFA configuration. Never log passwords, cookies, recovery codes or connection strings.
- **CV unavailable** — check the CV migration and whether a PDF has been uploaded. Replacing it bypasses the draft workflow.

The [maintenance utilities](../scripts/maintenance/) create the contact table or delete empty tracker rows. They are manual operations against the selected database. Neither runs during build, startup or tests.
