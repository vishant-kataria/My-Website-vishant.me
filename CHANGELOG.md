# Changelog

## v1.3.0.3 — Faster project previews with Azure and Cloudflare · 2026-12-19

- Projects Explorer preloads visible screenshots so switching folders no longer requires a separate database request for each migrated preview.
- The editor compresses screenshots to WebP and stores them on Azure. Neon keeps a reference to each image.
- Public previews use Cloudflare and browser caching for 24 hours. Replacing a screenshot gives it a new URL immediately.
- Hidden previews use authenticated storage. Previously public copies can remain cached until expiry. Bundled previews remain available if an image fails to load.

## v1.3.0.2 — Repository cleanup and contributor guides · 2026-12-18

- Rewrote the README with a route map, request flow diagram and local setup instructions. Added guides for contributors, backend configuration and automated releases.
- Moved authentication to `server/auth/`, development and maintenance tools to `scripts/`, tests to `tests/` and architecture and roadmap documentation to `docs/`. Public URLs stay the same.
- Added `npm run demo` for a local portfolio preview without credentials and `npm run check` for type checks, tests and the production build.
- Consolidated password and MFA test coverage, enabled unused TypeScript checks and removed an obsolete database experiment and commented-out form code.

## v1.3.0.1 — Shared CV and portfolio updates · 2026-12-18

- Vishant OS and the portfolio now open the same PDF at [View CV](https://vishant.me/api/cv). Replace it from **Manage Portfolio → Welcome → CV**. Confirming an upload publishes it immediately without publishing other drafts.
- Guestbook verification starts in the background when the portfolio opens. Only sending a message requires verification.
- Replaced section chimes with optional ambient music. It fades between chords and pauses when the tab is hidden.

## v1.3.0.0 — Portfolio and guestbook · 2026-12-18

- Start desktop, Projects and sign-in wallpapers before settings arrive. Serve smaller WebPs, local fonts and cached thumbnails, with private Azure storage for uploaded wallpapers and photos.
- Rebuilt `/portfolio/` around a tree illustration, selected work, photography, interests, stories and music. Empty sections disappear automatically. Section chimes start off, and the page respects reduced motion.
- Added **Manage Portfolio** to the owner console. Edit and reorder content, upload photos, preview changes, save a draft and publish. Individual draft stories stay private when the rest of the page goes live.
- Added anonymous guestbook messages. Visitors can send a private note or submit one for review. Only approved public notes float on the page, with controls to shuffle and pause them.
- Added an isolated local preview so sample photos, writing and letters stay out of the production build.

## v1.2.0.2 — WebP wallpapers and faster loading · 2026-12-18

- Switched the bundled wallpapers to full-resolution WebP. Meadow dropped from 1,905,638 to 219,232 bytes and Island from 3,449,718 to 568,652 bytes.
- Preload Meadow on the desktop, Projects and owner sign-in while the published settings load. The saved choice still controls which wallpaper appears.
- Updated Studio, the owner overview and local preview server to use the same WebP assets. Kept the original PNGs as source files.

## v1.2.0.1 — Consistent wallpaper on startup · 2026-12-18

- Wait for the published wallpaper and local preferences before painting the desktop or Projects. Show the published wallpaper on owner sign-in, including after sign-out.

## v1.2.0.0 — Projects Explorer, Quick Look and Recycle Bin · 2026-12-18

- Replaced the public Projects list with a resizable Explorer on the desktop and at /projects/. Search by name, description or technology. Press Space for Quick Look and use the square button to maximize or restore.
- Added five website screenshots, optional owner uploads and folder artwork for projects without screenshots.
- Added Featured, All Projects, In development and Recycle Bin. Featured My Links and Payments.
- Archived HTML Lab and YouTube Downloader without deleting them. The Recycle Bin replaces HTML Lab in the dock. Both entries link to GitHub and the lab also opens its original webpage.
- Moved project management to /admin/ → Projects with visibility, archive, restore, description, technology tags and repository controls.

## v1.1.0.1 — Dock controls and change history · 2026-12-18

- Logged dock and wallpaper changes alongside app history. Added direct pin controls, a published-defaults preview and a sidebar version label.

## v1.1.0.0 — Admin, app management and Wallpaper Studio · 2026-12-18

- Added custom app icons with a built-in fallback and expanded the wallpaper library to 12 images, fetched individually.

- Added the owner overview, application editor, pin and visibility controls, change history and undo.
- Added dock presets, size and position controls, wallpaper upload and visibility, and local visitor photos. Publishing requires a fresh owner confirmation.

- Added /admin/ sign-in, session countdown, recent activity and sign-out across devices shared with Projects and application management.
- Implemented authenticator and one-time recovery codes, server-side replay prevention, CSRF checks, additional verification for sensitive writes and shared rate limits. Production enrollment and database migration are pending.

- Created and seeded the Neon application table with restricted access and revision tracking.
- Connected the desktop to the public application API with a bundled fallback. Added owner-only list, create, edit and delete operations under the existing Projects session.

- Centralized the app drawer and dock definitions in a typed local catalog. Changes to default pins preserve existing visitor preferences.

## v1.0.0.0 — Vishant OS desktop · 2026-12-18

- Replaced the landing page with Vishant OS, a retro desktop with a searchable drawer and customizable dock.
- Added Island and Meadow wallpapers, animated water, stars and fireflies, and reduced-motion support.
- Added a searchable Projects window with featured links, local setup links, minimize, restore, resize and a full-page route.
- Saved wallpaper and dock choices per browser. Added full-screen mobile windows.
- Migrated the new desktop and animation modules to strict TypeScript. Production serves compiled JavaScript.
- Preserved existing backend APIs, credentials, database schema, owner access and legacy page routes.
