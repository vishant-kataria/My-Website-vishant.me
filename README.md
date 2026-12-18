# Vishant OS

Vishant Kataria’s personal site combines a desktop homepage, a Projects explorer and a standalone portfolio.

## Preview the portfolio locally

Use Node.js 24 or 26. In PowerShell, run these commands from the repository root.

```powershell
npm.cmd ci
npm.cmd run build
$env:PORTFOLIO_DEMO = '1'
node local-server.mjs
```

Open the [portfolio](http://127.0.0.1:42763/portfolio/) and [local editor](http://127.0.0.1:42763/admin/?portfolio-preview=1). This demo stores edits in the ignored `.portfolio-demo/` directory. It allows anyone on the same computer to edit sample data. Run it without production credentials.

Stop with Ctrl+C and run `Remove-Item Env:PORTFOLIO_DEMO` before returning to regular development.

## Checks and deployment

Run `npm run typecheck`, `node --test server/*.test.mjs` and `npm run build`. See the [architecture](ARCHITECTURE.md), [database and storage setup](server/permissions/README.md) and [changelog](CHANGELOG.md).

## Original project note

the is my first website

these are all the codes

author = GMvishant

I am the best
