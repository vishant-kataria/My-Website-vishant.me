# Changelog

## v1.1.0.1 — 2026-12-18

- Logged dock and wallpaper changes alongside app history. Added direct pin controls, a published-defaults preview and a sidebar version label.

## v1.1.0.0 — 2026-12-18

- Added custom app icons with a built-in fallback and expanded the wallpaper library to 12 images, fetched individually.

- Added the owner overview, application editor, pin and visibility controls, change history and undo.
- Added dock presets, size and position controls, wallpaper upload and visibility, and local visitor photos. Publishing requires a fresh owner confirmation.

- Added /admin/ sign-in, session countdown, recent activity and sign-out across devices shared with Projects and application management.
- Implemented authenticator and one-time recovery codes, server-side replay prevention, CSRF checks, additional verification for sensitive writes and shared rate limits. Production enrollment and database migration are pending.

- Created and seeded the Neon application table with restricted access and revision tracking.
- Connected the desktop to the public application API with a bundled fallback. Added owner-only list, create, edit and delete operations under the existing Projects session.

- Centralized the app drawer and dock definitions in a typed local catalog. Changes to default pins preserve existing visitor preferences.

## v1.0.0.0 — 2026-12-18

- Replaced the landing page with Vishant OS, a retro desktop with a searchable drawer and customizable dock.
- Added Island and Meadow wallpapers, animated water, stars and fireflies, and reduced-motion support.
- Added a searchable Projects window with featured links, local setup links, minimize, restore, resize and a full-page route.
- Saved wallpaper and dock choices per browser. Added full-screen mobile windows.
- Migrated the new desktop and animation modules to strict TypeScript. Production serves compiled JavaScript.
- Preserved existing backend APIs, credentials, database schema, owner access and legacy page routes.
