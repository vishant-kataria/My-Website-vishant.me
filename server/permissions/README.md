# Website database access

Use the database owner only for migrations and maintenance. Create plain
Postgres logins without role memberships or elevated privileges. Run each
SQL file in one transaction as the owner in its respective database.
Keep credentials out of source control and browser code.

| Setting | Login | Access |
| --- | --- | --- |
| CONTACT_DATABASE_URL | site_contact | Insert contact form fields |
| DATABASE_URL (production) | site_tracker | Read dates and append one measurement |
| DATABASE_URL (local only) | site_tracker_local | Also clear drinks or weights |
| PROJECTS_READ_DATABASE_URL | site_projects_read | Read public data and call the rate-limited guestbook function |
| PROJECTS_DATABASE_URL | site_projects_admin | Edit projects and portfolio content, moderate letters and manage sessions |

Apply tracker.sql to the contact and tracker database and projects.sql to
the projects database after the [admin schema](../auth/schema.sql). Set the four runtime variables
before deploying. Never publish the local tracker login. The public routes
require their own connections and do not fall back to admin credentials.

Backups made before these roles were added may require reapplying the grants
and tracker function after a restore. Test recovery on an isolated branch.

## Image delivery

Built-in wallpapers and responsive variants ship with the Vercel build.
Store custom wallpapers and portfolio photos on Azure using the dedicated
service under `infra/assets`. Run install.sh as root from that directory on the VM.
Add a Cloudflare Tunnel published application for assets.vishant.me pointing
to http://127.0.0.1:4386. Do not cache this hostname or open a firewall port.
The image service validates a bearer key on every file operation. Keep
/etc/vishant-assets.env root-only. Back up /var/lib/vishant-assets separately.
Vercel checks the Neon publication state before returning files. Only public
image responses may be cached, for five minutes. Hiding content does not
revoke previously downloaded copies.

## Portfolio

Before deploying the portfolio API, check the target environment and complete these steps.

1. Apply `portfolio.sql` once as owner in the Projects database after the existing Projects grants. Check for an existing migration first. The initial public and draft documents are null, so the site uses `portfolio/defaults.json` until the first publication.
2. Apply `portfolio-cv.sql` once in the Projects database. Use **Manage Portfolio → Welcome → Upload new CV** to populate the single public PDF. The CV is independent of draft content.
3. Set ASSET_SERVICE_KEY as a sensitive Production variable in the website Vercel project, matching the Azure service environment file.
4. Configure a Turnstile widget covering `vishant.me` and `www.vishant.me`. Set `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` in the server environment. Only the site key may reach the browser. The production guestbook accepts these two hostnames. A Vercel preview URL cannot demonstrate a successful production submission.
5. Verify that the public API omits drafts and private letters. Test an owner upload, check that its public URL returns 404 while unpublished, then verify publication and hiding. Confirm a guestbook submission requires a valid challenge and approval before it can appear.

Use separate test resources for preview deployments. Do not put credentials in source, logs or browser storage. Keep backups of both database records and the Azure files they reference. The guestbook limits public submissions to five per 15 minutes per keyed network address. The rate key is stored separately and expired entries are removed on the next submission.

### Isolated local preview

For an isolated preview, run `npm run demo`
in PowerShell without loading any credentials. Open
`http://127.0.0.1:42763/admin/?portfolio-preview=1` and `http://127.0.0.1:42763/portfolio/`.
This local server grants demo editing to anyone on the same computer. It only serves
the local preview data in the ignored `.portfolio-demo/` directory and disables live APIs.
Stop the server with Ctrl+C. If you set PORTFOLIO_DEMO manually, unset it before running npm run dev.
