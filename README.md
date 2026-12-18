![Vishant OS](docs/showcase/banner.png)

# Vishant OS

[Live desktop](https://vishant.me/) · [Portfolio](https://vishant.me/portfolio/) · [Projects](https://vishant.me/projects/) · [Releases](https://github.com/vishant-kataria/vishant-os/releases) · [Changelog](CHANGELOG.md)

Vishant Kataria’s personal website opens as a desktop. Visitors can launch apps, explore projects, change their wallpaper or open a standalone portfolio. The owner manages content, appearance and guestbook messages through a separate console.

**Stack** · TypeScript and browser JavaScript · Node.js · Vercel · Neon PostgreSQL · Azure · Cloudflare Tunnel and Turnstile

| [Desktop](https://vishant.me/) | [Portfolio](https://vishant.me/portfolio/) |
| --- | --- |
| ![Vishant OS desktop with launcher and dock](docs/showcase/screen.jpg) | ![Portfolio with a reader under a tree](docs/showcase/portfolio.jpg) |

## Start here

Use Node.js 24 or 26 with npm. Run commands from the repository root. In PowerShell, use `npm.cmd` if script execution is restricted.

```sh
npm ci
npm run demo
```

Open the [sample portfolio](http://127.0.0.1:42763/portfolio/) and [demo editor](http://127.0.0.1:42763/admin/?portfolio-preview=1). Try editing a story, previewing the draft and publishing it. Refresh the public tab to see the change. The demo needs no secrets. Edits stay under `.portfolio-demo/` on your computer. Anyone on that machine can edit demo content. Stop with Ctrl+C.

For the **connected site**, configure a private `.env.local` using the [server guide](server/README.md), then run `npm run dev`. Open [localhost](http://127.0.0.1:4173/). Writes go to the configured services. Use isolated development resources. Rebuild after editing desktop TypeScript, CSS or assets. Restart the server after changing server modules.

## Find the code

| Area | Start here | What happens |
| --- | --- | --- |
| Desktop `/` | [Shell](index.html) · [Controller](desktop/os.ts) · [Catalog](desktop/catalog.ts) | Renders the launcher and dock, loads published apps and reconciles browser preferences. |
| Projects `/projects/` | [Explorer](desktop/explorer.ts) · [Editor](desktop/project-manager.ts) | The desktop opens Explorer with search, filters, Quick Look and Recycle Bin. The build generates the production entry from the desktop shell. |
| Portfolio `/portfolio/` | [Page](portfolio/index.html) · [Renderer](portfolio/script.js) · [Styles](portfolio/style.css) | Loads published sections, stories, photos and approved letters. [Defaults](portfolio/defaults.json) supply initial content before first publication. |
| Owner console `/admin/` | [Shell](admin/index.html) · [Console](desktop/console.ts) · [Owner API client](desktop/owner-api.ts) | Sign-in, session controls, app management, Projects, Studio and [Manage Portfolio](desktop/portfolio-manager.ts). |
| CV `/api/cv` | [Portfolio API](server/portfolio.mjs) · [Store](server/portfolio-store.mjs) | The desktop and portfolio open the same inline PDF. **Manage Portfolio → Welcome → CV** replaces it immediately on confirmation, independently of drafts. |
| Learning pages `/learnings/` | [Original pages](learnings/index.html) · [Contact handler](server/contact.mjs) | Legacy HTML exercises, contact form and tracker have their own routes and database permissions. |
| External sites | [Routing](vercel.json) · [App destinations](desktop/catalog.ts) | Vercel proxies `/link-tree`. Payments runs separately at [payments.vishant.me](https://payments.vishant.me/). |

## How a request travels

```mermaid
flowchart LR
  Browser -->|pages and assets| Vercel
  Vercel --> Static["dist/"]
  Vercel -->|/api/*| Public["api/website.mjs"]
  Vercel -->|/projects/api/*| Owner["api/project-admin.mjs"]
  Owner --> Auth["server/auth/"]
  Auth --> DB[(Neon)]
  Public --> DB
  Public -->|guestbook verification| Turnstile
  Public --> Images["Image service via Cloudflare Tunnel"]
  Auth --> Images
  Images --> Azure["Azure VM storage"]
```

**Example — publishing a photo.** The editor compresses the image, then sends it through the authenticated API. The image service stores WebP bytes on Azure. Neon tracks the image ID and which documents reference it. Saving a draft keeps the edit private. Publishing updates the visitor-facing document. The public image endpoint checks visibility before returning the file.

**Visitor state** stays in the browser for desktop preferences. Neon stores shared settings, project records, portfolio drafts, publications, letters and the current CV. Built-in wallpapers ship with the site. Uploaded photos and wallpapers live on Azure. See the [architecture guide](docs/ARCHITECTURE.md) for session rules, visibility and caching.

## Check a change

| Command | Purpose |
| --- | --- |
| `npm run typecheck` | Check desktop TypeScript, including unused locals and parameters. |
| `npm test` | Run the Node test suite in [tests/](tests/). |
| `npm run build` | Compile browser modules, generate wallpaper variants, assemble `dist/` and scan for credentials and maintenance files. |
| `npm run check` | Run all three checks in sequence. |

For UI changes, check desktop and mobile widths, keyboard navigation and reduced motion. For publishing changes, compare the owner preview with a fresh public tab. Test live integrations separately from demo mode.

## Contributor guide

- [Architecture](docs/ARCHITECTURE.md) explains browser state, data flows and deployment boundaries.
- [Server guide](server/README.md) maps API handlers, configuration and storage. [Database setup](server/permissions/README.md) covers roles and migrations.
- [Development and releases](CONTRIBUTING.md) covers checks, deployment and automatic GitHub Releases.
- [Roadmap](docs/ROADMAP.md) tracks plans. [Changelog](CHANGELOG.md) records shipped changes.
- [Build and preview scripts](scripts/) run from the root. [Infrastructure](infra/assets/) contains the separate VM image service.

Edit source files directly. The build regenerates `dist/`. Keep credentials, local notes, demo state and private uploads out of Git. To enable the repository’s staged-file check, run `git config core.hooksPath .githooks`.
