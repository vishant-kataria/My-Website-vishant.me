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
| PROJECTS_READ_DATABASE_URL | site_projects_read | Read four public columns |
| PROJECTS_DATABASE_URL | site_projects_admin | Edit projects and manage sessions |

Apply tracker.sql to the contact and tracker database and projects.sql to
the projects database after the admin schema. Set the four runtime variables
before deploying. Never publish the local tracker login. The public routes
require their own connections and do not fall back to admin credentials.

Backups made before these roles were added may require reapplying the grants
and tracker function after a restore. Test recovery on an isolated branch.
