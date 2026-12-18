# Vishant OS roadmap

The homepage should be fun to explore while keeping work and contact details easy to find. The island is wallpaper. Adding an application should never require repainting the scene.

## v1.0.0.0 — Desktop foundation

- [x] Animated island and meadow, reduced motion and mobile windows
- [x] Searchable launcher, dock preferences and Projects window
- [x] Strict TypeScript for desktop code and credential checks in the build

## v1.1.0.0 — Owner controls

Start with the application catalog. The first acceptance test is adding a Discord invitation, pinning it and hiding it again without deploying code.

1. Define stable IDs, title, destination, icon, accent, order, visibility, default pin and launch mode. Seed the catalog from the current apps. Preserve local preferences by ID when new apps appear.
2. Keep an offline fallback and expose only published entries. Allow approved internal routes and validated HTTPS destinations. Keep privileged routes behind server authorization regardless of visibility.
3. Build an authenticated editor with preview, publish, change history and rollback. Evaluate admin.vishant.me, session isolation and least-privilege database roles before moving existing owner tools.
4. Add official wallpaper and icon uploads. Compare R2 and Vercel Blob costs, constrain sizes and formats, decode and re-encode images, and retain a default fallback.
5. Add welcome text, profile, résumé and default dock editing. Decide whether announcements and privacy-conscious analytics are worth maintaining.

## v1.2.0.0 — Visitor personalization

- Personal wallpaper picker with crop, preview and reset. Store images locally in IndexedDB. No automatic uploads or account required.
- Handle quota errors and storage clearing. Keep preferences local to each browser.
- Explore themes, optional sounds, animation controls and desktop shortcuts.

## v1.3.0.0 — Remaining pages

Redesign Projects as a file explorer and Portfolio as a profile. Keep résumé and demo URLs shareable. Preserve Payments and My Links destinations. Archive HTML exercises and add a themed 404 page. Decide which services warrant independent status monitoring.

## v1.4.0.0 — Optional experiments

Prototype a desktop pet, terminal, music player, games and journal individually. Add moderation before opening a guestbook.

## v2.0.0.0 — Community

Start with Discord. Add accounts, profiles, events, synchronization and community projects only when there is demand and a moderation plan.

## Release practice

Keep the four-part Git release label. Test a preview before updating main. Record user-facing changes in CHANGELOG.md and implementation changes in ARCHITECTURE.md.
