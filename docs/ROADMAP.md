# Vishant OS roadmap

The homepage should be fun to explore while keeping work and contact details easy to find. The island is wallpaper. Adding an application should never require repainting the scene.

## v1.0.0.0 — Desktop foundation

- [x] Animated island and meadow, reduced motion and mobile windows
- [x] Searchable launcher, dock preferences and Projects window
- [x] Strict TypeScript for desktop code and credential checks in the build

## v1.1.0.0 — Owner controls

Start with the application catalog. The first acceptance test is adding a Discord invitation, pinning it and hiding it again without deploying code.

1. [x] Define the local typed catalog with stable IDs, titles, destinations, icons, colors, order, visibility, default pins and launch modes. Preserve visitor preferences when the catalog changes.
2. [x] Create and seed public.desktop_apps in Neon. Verify reader visibility and admin writes with rollback.
3. [x] Build the public and owner application API, validate destinations and connect the desktop with its local fallback.
4. [x] Share the Projects session with the owner sign-in page at /admin/. Verify expiry and sign-out for both APIs.
   - [x] 4.1 Implement and locally test authenticator codes, recovery, CSRF, login history, session limits and sensitive action checks.
   - [x] Completed private enrollment and installed the Neon migrations.
   - [ ] Owner acceptance check after release: sign in, confirm a sensitive action and sign out.
5. [x] Design the owner dashboard and navigation. Review the [Figma desktop flow](https://www.figma.com/design/NK6OJNcR5Lv0ua7uspe3ro/?node-id=29-2) and [mobile mockups](https://www.figma.com/design/NK6OJNcR5Lv0ua7uspe3ro/?node-id=29-558). The design prototype simulates publishing. Keep the implementation on the same origin for this release.
6. [x] Implement the local owner dashboard with app editing, preview, publishing, history, undo, dock controls and wallpaper management.
7. [x] Local custom icon uploads and on-demand wallpaper storage. Applied studio.sql on 2026-12-18. Revisit object storage if the library grows beyond 12 uploads.
8. [x] Run release tests and ship v1.1.0.0 through Vercel. Evaluate profile editing and announcements for a later release.

### Future Azure evaluation

Keep Payments isolated. Inventory VM capacity, patching, backups and monitoring before deciding. Rehearse with a separate service account, environment, process, port and staging hostname. Preserve Vercel rewrites, CSP, the Link Tree proxy, cleanup scheduling and origin checks. Replace Vercel-specific IP extraction only after verifying trusted proxy configuration. Test rollback before a DNS cutover.

## v1.2.0.0 — Projects Explorer

- [x] Projects Explorer, Quick Look, public Recycle Bin, project editor and visibility controls.
- [x] Publish the Explorer at /projects/ and move management into the owner dashboard.
- [x] Ship screenshot previews, archive migrations, GitHub links and the standalone Recycle Bin.

### Remaining page work

Keep demo URLs shareable. Preserve Payments and My Links destinations. Add a themed 404 page. Decide which services warrant independent status monitoring.

## v1.3.0.0 — Portfolio and guestbook

- [x] Build the responsive Letters design with selected work, a photo gallery, stories and optional chimes.
- [x] Add owner editing, previews, draft saving, publication, section ordering and visibility controls.
- [x] Support private messages and moderated public letters in the guestbook.
- [ ] Verify the production release on desktop and mobile, including photo access and guestbook moderation.

## v1.3.0.1 — Shared CV and portfolio updates

- [x] Serve the same CV on the desktop and portfolio with direct replacement from Admin.
- [x] Start guestbook verification on page load and offer ambient music.
- [x] Publish GitHub Releases from changelog entries for future version tags.

### Future visitor personalization

- Personal wallpaper picker with crop, preview and reset. Store images locally in IndexedDB. No automatic uploads or account required.
- Handle quota errors and storage clearing. Keep preferences local to each browser.
- Explore themes, optional sounds, animation controls and desktop shortcuts.

## v1.4.0.0 — Optional experiments

Prototype a desktop pet, terminal, music player, games and journal individually.

## v2.0.0.0 — Community

Start with Discord. Add accounts, profiles, events, synchronization and community projects only when there is demand and a moderation plan.

## Release practice

Keep the four-part Git release label. Test a preview before updating main. Record user-facing changes in the [changelog](../CHANGELOG.md) and implementation changes in [architecture](ARCHITECTURE.md). Follow the [release checklist](../CONTRIBUTING.md#release-process).
