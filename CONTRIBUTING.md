# Contributing to Vishant OS

Start with the [site map and quick start](README.md). Read the relevant feature and its tests before editing. Use a focused branch and keep unrelated workspace files out of commits.

## Common changes

- **Edit published content** in Admin. Editing `portfolio/defaults.json` changes the fallback. It does not overwrite a published Neon document.
- **Change a desktop app** in `desktop/catalog.ts` and check the published row. Keep app IDs stable because visitors save preferences by ID. Add a matching test for launch behavior.
- **Change Projects** in `desktop/explorer.ts` or `desktop/project-manager.ts`. Keep public filtering in the server queries. The production Projects page is generated during the build.
- **Change an API** in the appropriate handler and service. Check the equivalent route in `scripts/local-server.mjs`. Update tests, permissions and docs together.
- **Change storage** using a reviewed migration on a separate database first. Keep private image files and database records backed up together.

## Before submitting

1. Run `npm run check`. Inspect `git status --short` and `git diff --check`.
2. Preview affected pages locally. Test a fresh browser session and saved preferences. For owner features, check unauthenticated access, stale edits and private content.
3. Describe what changed, how it was tested and any deployment prerequisites. Keep database URLs, codes, credentials and user data out of screenshots and logs.

## Release process

Vercel deploys the website from `main`. GitHub Releases are published separately by [the tag workflow](.github/workflows/release.yml).

1. Choose the next four-part version. Update the footer in `admin/index.html` and add one section at the top of [CHANGELOG.md](CHANGELOG.md) using the format below. Include user-visible changes and any required operator steps. Use absolute URLs for website links.
2. Run the checks, review the diff, then merge the release commit into `main`. Check the Vercel deployment, live routes and version label.
3. Create an annotated tag on the verified commit and push that tag. For example, replace the placeholders in `git tag -a VERSION COMMIT -m "Vishant OS VERSION"` and `git push origin refs/tags/VERSION`.
4. Verify [Actions](https://github.com/vishant-kataria/My-Website-vishant.me/actions/workflows/release.yml) and [Releases](https://github.com/vishant-kataria/My-Website-vishant.me/releases). The workflow publishes the tagged changelog section and marks the version latest. It skips existing releases.

```markdown
## vX.Y.Z.W — Short release title · YYYY-MM-DD

- Describe a change and how someone can use it.
```

The [release script](.github/release.mjs) rejects missing, duplicated or empty sections. To check the notes locally without publishing, set `GITHUB_REF_NAME` to the version and run `node .github/release.mjs --check`. If a workflow fails, inspect the tagged file. Retry a transient failure in Actions. For incorrect notes in an existing tag, publish or edit that release manually without moving the tag.

For rollback, restore the known-good Vercel deployment and verify database compatibility before redirecting traffic. Restoring code does not restore database rows or image files.
