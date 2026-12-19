# Vishant OS architecture

[Repository overview](../README.md) · [Server guide](../server/README.md) · [Roadmap](ROADMAP.md)

## Local development

Use Node 24 or 26 and npm. Run `npm ci`, then `npm run dev` with the owner's existing private .env.local. Visit http://127.0.0.1:4173/. Run `npm run build` after editing desktop files and refresh. The server reads the compiled desktop from dist and serves legacy pages from their source directories.

For an offline static build no database credentials are needed. Run `npm run typecheck`, `node --test tests/*.test.mjs` and `npm run build`. Keep all environment files private. Never put secrets in desktop code, docs or browser storage.

## Request flow

    / → index.html → desktop/os.js → desktop/island.js
                      ↓
             POST /api/projects → api/website.mjs → server/database.mjs → Neon
                      ↓
             /projects/ → Projects Explorer, with editing in /admin/ → Projects

- desktop/catalog.ts defines the app catalog and reconciles saved preferences. desktop/os.ts handles the DOM, window lifecycle, search and storage. The single active panel can be minimized. Opening a different app replaces its content. At 740px and below, windows fill the screen.
- desktop/island.ts draws highlights on a transparent canvas aligned to the cover crop. It pauses on background tabs, reduced motion and Meadow. A new image needs its own effect coordinates or a static fallback.
- desktop/os.css controls layout, hover and responsive styling. index.html holds the shell and templates. The dock and apps are independent of the wallpaper.
- localStorage key `vishant-os-v1` holds wallpaper, order and hidden app IDs. Apply saves in the current browser. Reset restores defaults after Apply.
- The project list validates incoming rows at runtime. projects/links.mjs validates public destinations and projects/links.d.mts describes its TypeScript interface. Keep them synchronized. The directory shows an error if the public list fails.
- /portfolio/ is a standalone portfolio. /learnings/ retains its existing code. /link-tree is a Vercel rewrite. Payments opens externally. Existing owner endpoints, practice data and authentication remain server-side.

## Project screenshots

The editor sends compressed WebP to the authenticated project API. Azure stores the bytes. Neon holds an `azure:<uuid>` reference or an owner-only `azure-private:<uuid>` reference for hidden projects. The anonymous route at `https://assets.vishant.me/projects/<uuid>.webp` serves only public project images. Replacements get fresh URLs. Hiding a project removes the original at the origin, but cached copies can remain for 24 hours. Never upload sensitive images as public previews.

Explorer warms up to nine previews and keeps bundled screenshots for outages. Legacy inline previews continue to use the private API during rollout. Deploy the asset service first, then the site, then switch staged database references after verifying each upload.

## Portfolio and guestbook

The responsive page in `portfolio/` loads the published document and approved letters from `POST /api/portfolio`. The bundled `defaults.json` is public and supplies the initial content. Keep all sample content and private drafts out of it. Story links use `/portfolio/#story/<id>`. Photos load through `GET /api/portfolio-image?id=<uuid>`.

`desktop/portfolio-manager.ts` uses the existing authenticated owner console and `POST /projects/api/portfolio` for draft saves, publication, uploads and moderation. Saves check the document revision to detect concurrent edits. The preview opens a same-origin tab with a copy of the editor state in session storage. Its photo requests use the owner-only `/projects/api/portfolio-image` route. Publishing excludes hidden sections, hidden items and individual draft stories on the server.

The Projects database stores the document, image references, messages and submission limits. The production storage design keeps compressed WebP bytes in a private Azure image service behind Cloudflare Tunnel. The server checks image visibility before serving files. The reader uses published views for images, content and messages. It can also read the current CV and call the guestbook submission function.

Visitors use `POST /api/letter` to submit a message of up to 280 characters. The production path requires Cloudflare Turnstile verification and limits submissions by network address. Public submissions start pending. The owner can publish, hide or remove them. A private note can be read or deleted by the owner and cannot be published.

See [deployment prerequisites and isolated local preview](../server/permissions/README.md#portfolio). The demo uses local files and an editor restricted to loopback. It does not establish that production services are configured.

### Shared CV and audio

Both the desktop Resume tile and the portfolio link use `GET /api/cv`. The response is an inline PDF with caching disabled. The authenticated `replace-cv` action replaces the single Neon row immediately. It accepts a base64 PDF up to 2 MiB decoded and checks the header and trailer. It does not inspect the document for private information. Review the PDF before publishing.

Turnstile starts on page load when the guestbook is active. Only submitting a message requires its token. Ambient music starts after a visitor presses the speaker button and pauses in background tabs.

## Neon application catalog

Applied server/permissions/desktop-apps.sql once to the Projects database on 2026-12-18. The migration fails on an existing table. The desktop starts with the bundled catalog and requests published entries on each page load. A failed request leaves the fallback in place. Keep private information out of both catalogs.

The public.desktop_apps table holds the seed entries and owner changes. The All apps control stays local and hidden from the public query. Use PROJECTS_READ_DATABASE_URL to select only id, name, icon, color, sort_order, visible, pinned, mode and destination ordered by sort_order and id. Row-level security filters hidden entries. Do not use SELECT * with this role.

After server-side authentication, PROJECTS_DATABASE_URL permits administrative reads and writes. Use the current revision in update and delete conditions to detect stale changes. Updates increment revision automatically. Validate destinations in the API and resolve icons from the trusted local library.

## Owner authentication

The public shell at /admin/ contains no private records. It uses desktop/owner-api.ts and the same /projects/api/auth endpoint as Projects. POST checks the password and a fresh authenticator code or unused recovery code. GET returns session state, remaining seconds and a session-bound CSRF token. DELETE signs out the current session or all sessions with {"all":true}. GET /projects/api/history returns the most recent 20 events. Daily cleanup removes events older than 30 days.

Owner v3 sessions expire after 15 minutes without authenticated requests or two hours total. At most six are retained. New login attempts and step-up confirmations share a global budget of 40 in five minutes, plus five per IP in 15 minutes with individual failures cleared on success. Two password checks may run concurrently per process. PostgreSQL consumes each valid time step and each recovery digest once. Never delete consumed factors during normal cleanup.

Authenticated non-GET requests require X-CSRF-Token. Application writes and project deletions also require reauth containing password and a fresh code. Wait for the next code after sign-in. Old v2 cookies do not grant v3 access.

Keep the dashboard on the same origin. The host-only, HttpOnly cookie stays scoped to /projects, including its API routes. Production requires HTTPS. The local server needs a private PROJECTS_ADMIN_SCRYPT verifier for interactive sign-in. Tests use temporary verifiers and mocked sessions. Never pair a test verifier with a production database.

### Owner MFA activation

1. Keep production on its current release until enrollment and the migration are ready. Use an isolated database and separate authenticator entry for preview tests.
2. In a private terminal run `node "server/auth/enroll-mfa.mjs"`. Add a new time-based entry to your authenticator, verify it and store the ten recovery codes separately. Keep the setup key, codes and configuration out of chat, screenshots, source control and browser storage.
3. Save the generated JSON as the private server variable PROJECTS_ADMIN_MFA alongside PROJECTS_ADMIN_SCRYPT. Use separate credentials from Payments. Missing configuration disables sign-in. To replace lost factors repeat enrollment, replace the variable and redeploy. Configuration changes invalidate existing sessions.
4. Apply server/permissions/owner-mfa.sql once on the target Projects database after the original roles and schema exist. It creates separate v3 state and leaves the previous release's records alone. Verify grants, cleanup, sign-in, private setup links, a second-factor challenge and sign-out before routing public traffic. Keep previous releases protected. Rolling back to v1.0 also reverts its sign-in protections.

## Owner dashboard and appearance

Run server/permissions/studio.sql once after desktop-apps.sql before enabling the dashboard. It adds a single revisioned settings record, a public view that excludes private images, and a trigger recording application changes. The editor reads the last 50 changes from GET /projects/api/changes. Restoring an app issues a new authenticated write. History retains previous application URLs, so use public destinations only.

The /admin/ console uses desktop/console.ts, manage.ts and studio.ts. GET /projects/api/studio loads the owner library. PATCH requires the revision, full settings, fresh owner confirmation and optionally one upload or removal. POST /api/studio reads only the published view with the public role. The library supports 12 custom WebP images up to 1920 pixels and 500 KiB each. Settings contain metadata only. GET /api/wallpaper?id= checks published settings and reads the selected Azure variant, with public_wallpaper_files for legacy records. GET /projects/api/wallpaper?id= requires an owner session. App rows keep an optional 128px WebP data URL up to 32 KiB alongside the built-in fallback. Visitor photos stay in IndexedDB on their own device. Reset follows owner defaults.

## Application API

| Method and path | Contract |
| --- | --- |
| POST /api/apps | Same-origin JSON body `{}`. Returns visible entries in display order without revisions. |
| GET /projects/api/apps | Owner session required. Includes hidden entries and revision strings. |
| POST /projects/api/apps | Create a full app record, excluding revision. Returns 201. |
| PATCH /projects/api/apps | Send id, current revision string and changed fields. Returns the updated record. |
| DELETE /projects/api/apps | Send id and revision string. Returns the deleted ID. |

Management uses the Projects session cookie. Send writes as same-origin application/json. Refresh on 409 (duplicate ID or stale edit), sign in on 401 and correct invalid fields on 400. The desktop does not send owner credentials to the public route.

Example creation payload for a hidden shortcut

```json
{"id":"community","name":"Community","icon":"links","color":"lav","sort_order":100,"visible":false,"pinned":false,"mode":"external","destination":"https://example.org/"}
```

Keep IDs stable. The shared projects/app-schema.mjs validator accepts known icons, colors, window handlers, approved internal pages, HTTPS links and simple mailto addresses. All apps and Customize are reserved. Other built-ins can be hidden instead of deleted. Header links and the independent project directory remain separate from launcher visibility. A hidden built-in may appear in the bundled fallback when offline. Visibility is never authorization.

## Maintaining the bundled catalog

Edit createCatalog in desktop/catalog.ts to update the fallback. The dock keeps All apps and Customize at its ends. Returning visitors retain their wallpaper, relative order and hidden choices for surviving pins. New pins appear last.

For a new window, extend Panel, the click handler and show(). Test changes with `node --test tests/catalog.test.mjs` and check narrow screens. Owners can publish catalog changes in Admin.

## Build and deployment

TypeScript is a pinned development dependency. scripts/build-site.mjs runs the compiler with strict checks and emits ES modules to dist/desktop. Import paths end in .js because browsers load the compiled files. Edit .ts sources only. Static files are copied separately. Vercel serves dist and handles API functions and rewrites using vercel.json. Keep credential scans and security headers enabled.

Before launch, check the island, drawer, keyboard navigation, window controls, wallpaper persistence, mobile overflow, projects and external links. Test preview without modifying owner records. Confirm the production deployment matches the intended Git commit and verify vishant.me. Tag that commit after verification.

For rollback, restore the previous known-good production deployment in Vercel, verify the domain and public API, then revert the offending change in Git before the next release. The additive owner-mfa.sql and studio.sql migrations were applied on 2026-12-18. Keep their tables intact during rollback.

## Projects Explorer (v1.2.0.0)

On 2026-12-18 the Projects database received server/permissions/project-previews.sql followed by server/permissions/project-archive.sql. Both are one-time migrations. Keep the columns, archive entries and row-level security policies intact during application rollback. The public list includes preview availability but omits image bytes. POST /api/preview remains available for older inline images. A null screenshot allows a bundled image for a matching project ID and URL. An empty string explicitly removes it. New projects use folder art until an owner uploads an image. No automatic capture runs on save. The build serves the desktop shell at /projects/ and /projects/index.html. Local instructions and owner APIs remain separate.

All Projects contains active entries. Featured is an active subset. In development and Recycle Bin are public separate sections. Hidden entries stay out of the public list, detail and screenshot APIs. Archive keeps setup fields and links but suppresses demo destinations. The dock and Explorer share the same archive. HTML Lab has an explicit Open webpage link to /learnings/. Its public source and the downloader repository are available in Quick Look.

The bin desktop app opens /#bin. The Projects window and bin both use desktop/explorer.ts. The owner editor in desktop/project-manager.ts uses authenticated GET /projects/api/projects for the complete list and revision-checked writes for edits. Hidden excludes a project from public responses. It does not restrict access to independently hosted websites or bundled image files.

Bundled wallpaper delivery uses desktop/wallpapers/*.webp. Original PNGs remain source assets. The HTML preload hint targets Meadow for first visits. Update both HTML hints when changing the long-term default. Published settings and visitor choices still determine what is displayed.
