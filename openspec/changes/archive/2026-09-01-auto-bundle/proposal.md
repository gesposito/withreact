## Why

The library's `model-context-auto` README hands a reader a script tag and a bookmarklet that load `https://webmcp.withreact.com/auto.js`, and its design counts on the demo site to serve that file. `site-shell` left the standalone bundle on the current deployment; at cut-over the domain moves to this site, and the tag and the bookmarklet would answer 404. The bundle already sits in the vendored `model-context-auto` package this site installs, so serving it is a copy, not a build.

## What Changes

- `bun run sync-auto` copies the vendored package's `dist/standalone.global.js` to `public/auto.js`; `predev` and `prebuild` run it, as they run the Excalidraw font copy, so a checkout serves the file after `bun install`.
- `public/auto.js` is git-ignored (the tarball is the source of truth) and left out of lint (it is the library's minified build output).
- The README lists the script beside the other sync scripts.

## Non-goals

- A `/auto` page, a derived-tools demo or any UI on this site: the do-not list rules out a second standalone embed demo. The file is served for the library's README, the bookmarklet and the video.
- A CDN, a versioned path or cache headers of its own; the bookmarklet's cache-busting query and Vercel's defaults for `public/` files cover a re-deploy.
- Vendoring anything new: `model-context-auto` is already a dependency of the vendored `react-model-context` and in the attribution list.

## Demo beat

The bookmarklet from the library's README, pressed on a page nobody can edit, loads the bundle from this origin and the deriver's status panel appears with the page's first derived tools.

## Capabilities

### New Capabilities
- none

### Modified Capabilities
- `site-shell`: a new requirement — the deriver bundle is served from this origin at `/auto.js`, copied out of the vendored package before every dev run and build, never committed.

## Impact

- New: `scripts/sync-auto.ts`, `test/auto-bundle.test.ts`; `public/auto.js` at run time, git-ignored.
- Changed: `package.json` (`sync-auto`, `predev`, `prebuild`), `.gitignore`, `eslint.config.mjs`, `README.md`, `test/kickoff/diagram-assets.test.ts` (the hooks now run two copies).
- Vercel: nothing to configure; `bun run build` runs `prebuild` after the install.
