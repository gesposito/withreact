## Context

`react-model-context` depends on `model-context-auto`, so the site's install already holds `node_modules/model-context-auto/dist/standalone.global.js` (see `package-vendoring`). The Excalidraw fonts reach `public/` the same way this bundle will: `scripts/sync-excalidraw-assets.ts`, run by `predev` and `prebuild`, with a git-ignored target. The `Permissions-Policy` and `Origin-Trial` headers apply to `/(.*)`, static files included (site-shell, D5). See proposal.md for why the file has to be on this origin.

## Goals / Non-Goals

**Goals:**
- The file the library's README points at exists on this origin after `bun install`, and is always the vendored package's own bytes.
- A checkout without the package still starts.

**Non-Goals:**
- A route handler, a rewrite or a redirect for `/auto.js`.
- A demo page; changing the library or its README.

## Decisions

**D1. Copy at `predev` and `prebuild` into `public/`, like the fonts.** One script, one hook chain, one ignore rule, the pattern the repository already has. Alternatives: a Next route handler reading `node_modules` at request time (a function invocation per load, and the package's `dist` would have to be traced into the function); committing the file to `public/` (it drifts from the tarball on every library sync, and `sync-packages --check` would not notice); importing the bundle from a page (bundled into the app under another URL).

**D2. A missing package is not an error.** The copy answers 0 bytes and writes nothing, so `predev` on a fresh checkout before `bun install` does not fail. On Vercel the install runs before the build, so `prebuild` finds the package.

**D3. `public/auto.js` is lint-ignored.** It is the library's minified build output; linting it would only report the minifier's style.

**D4. No cache headers of its own.** The bookmarklet appends a cache-busting query; the script tag in the README relies on Vercel's defaults for `public/` files, which revalidate on every deploy.

## Tools

The change registers no tools.

| name | scope | reads/writes | confirms | withheld |
| --- | --- | --- | --- | --- |
| (none) | | | | |

## Storage

Nothing; the site stores no state for this file.

## Third-party packages

| package | version | license | role |
| --- | --- | --- | --- |
| model-context-auto | 0.0.0 (vendored tarball, already installed) | MIT | the bundle that is copied |

## Risks / Trade-offs

- [A library sync changes the bundle while a dev server runs on the old copy] → `predev` refreshes it on the next `bun run dev`; `bun run sync-auto` refreshes it in place.
- [The bundle outgrows the library's 64 KB budget] → `test/auto-bundle.test.ts` fails here, as the library's own test does there.

## Migration Plan

1. Land the script, the hooks and the ignore rules; `bun run build` copies the file on the next deploy.
2. At cut-over the domain moves to this project and the library README's URL resolves here. Rollback: remove the hook; the current deployment keeps its copy until the domain moves.
