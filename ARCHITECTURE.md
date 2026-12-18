# Vishant OS architecture

## Local development

Use Node 24 or 26 and npm. Run `npm ci`, then `npm run dev` with the owner's existing private .env.local. Visit http://127.0.0.1:4173/. Run `npm run build` after editing desktop files and refresh. The server reads the compiled desktop from dist and serves legacy pages from their source directories.

For an offline static build no database credentials are needed. Run `npm run typecheck`, `node --test server/*.test.mjs` and `npm run build`. Keep all environment files private. Never put secrets in desktop code, docs or browser storage.

## Request flow

    / → index.html → desktop/os.js → desktop/island.js
                      ↓
             POST /api/projects → api/website.mjs → server/database.mjs → Neon
                      ↓
             /projects/ → existing owner sign-in and management

- desktop/os.ts owns the app catalog, DOM, window lifecycle, search and preferences. The single active panel can be minimized. Opening a different app replaces its content. At 740px and below, windows fill the screen.
- desktop/island.ts draws highlights on a transparent canvas aligned to the cover crop. It pauses on background tabs, reduced motion and Meadow. A new image needs its own effect coordinates or a static fallback.
- desktop/os.css controls layout, hover and responsive styling. index.html holds the shell and templates. The dock and apps are independent of the wallpaper.
- localStorage key `vishant-os-v1` holds wallpaper, order and hidden app IDs. Apply saves in the current browser. Reset restores defaults after Apply.
- The project list validates incoming rows at runtime. projects/links.mjs validates public destinations and projects/links.d.mts describes its TypeScript interface. Keep them synchronized. Featured destinations remain available on API failure.
- /portfolio/, /projects/ and /learnings/ retain their existing code. /link-tree is a Vercel rewrite. Payments opens externally. Existing owner endpoints, practice data and authentication remain server-side.

## Adding an application today

Edit the apps catalog in desktop/os.ts using a stable ID, title, CSS color token, trusted SVG path and destination. External links use HTTPS. For a new window, extend Panel, the click handler and show(). For a new dock favorite, update Favorite, defaults and preference migration, then test existing saved orders and narrow screens. The previous order currently resets if the set of defaults changes. Owner-managed publishing is planned in ROADMAP.md.

## Build and deployment

TypeScript is a pinned development dependency. build-site.mjs runs the compiler with strict checks and emits ES modules to dist/desktop. Import paths end in .js because browsers load the compiled files. Edit .ts sources only. Static files are copied separately. Vercel serves dist and handles API functions and rewrites using vercel.json. Keep credential scans and security headers enabled.

Before launch, check the island, drawer, keyboard navigation, window controls, wallpaper persistence, mobile overflow, projects and external links. Test preview without modifying owner records. Confirm the production deployment matches the intended Git commit and verify vishant.me. Tag that commit after verification.

For rollback, restore the previous known-good production deployment in Vercel, verify the domain and public API, then revert the offending change in Git before the next release. This release needs no database migration.
