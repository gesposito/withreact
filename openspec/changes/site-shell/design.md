## Context

The repo is a fresh `create-next-app` (Next 16.3.3, React 19.2.8, TypeScript, ESLint, `src/`, no Tailwind, Bun 1.4) with no tests, no headers and no dependency on the library. The reference is the prototype, which already runs the same frame as the current deployment on Vercel Hobby at webmcp.withreact.com. The library is unpublished and lives in a sibling repo `../react-model-context` as Bun workspaces. See proposal.md for motivation.

## Goals / Non-Goals

**Goals:**
- One registry and collaboration layer for the site; products add only their store, tools, views and panel catalog.
- The library reaches this repo and Vercel without a registry, a git URL or a private-repo token.
- The shared chrome carries the entry's patterns (decline reason relayed, activity feed, status) so no product re-implements them.
- Every task leaves `bun run build` green.

**Non-Goals:**
- Product tools or views.
- A design refresh: the prototype's tokens are kept as they are.
- Server-side state of any kind.

## Decisions

**D1. One registry in the root layout, one panel per product.** `src/app/providers.tsx` wraps the site in `ModelContextProvider` + `AgentProvider` (as the prototype does). Products mount `<AgentPanel>` themselves with their catalog, theme and layout. Alternative: a registry per product page, which would lose the cross-product activity feed the tracker's "follow progress" story needs and would re-detect the client on every navigation.

**D2. Vendor by tarball.** `scripts/sync-packages.ts` (run with Bun) runs `bun run build` in `../react-model-context`, then `bun pm pack --destination vendor/` per package, deletes older `<name>-*.tgz`, rewrites `dependencies[name] = "file:vendor/<name>-<version>.tgz"`, runs `bun install` to refresh `bun.lock`, and writes `vendor/MANIFEST.json` (`{ name, version, sourceCommit, packedAt }[]`) from `git rev-parse HEAD` in the sibling. `--check` compares the manifest with the sibling's HEAD. Alternatives: a git submodule plus workspace entry (Vercel needs the submodule public or a deploy key; more moving parts), `github:` dependencies (no subdirectory support for a monorepo package), publishing to npm (deferred by the user). Proven path: the prototype's pack-and-install precedent (`npm pack` + `file:` install). If Bun's lockfile misbehaves with a `file:` tarball, the fallback is `npm pack` + `bun install` on the produced tarball, which is what the precedent did.

**D3. Keep the prototype's tokens and fonts.** `globals.css` ports the prototype's `:root` custom properties, `Shantell Sans` (display), `Albert Sans` (body) and `DM Mono` (mono) via `next/font/google`, `color-scheme: light`. Kickoff will add accents per surface on top. Alternative: a new identity, which costs days the calendar does not have and would make the tracker (already designed on these tokens) a port-and-restyle.

**D4. Plain CSS.** `globals.css` for tokens and shared chrome, CSS modules for product-local rules. The prototype's Tailwind devDependencies were unused beyond two utility classes on `<html>`/`<body>`, which become plain rules.

**D5. Headers in `next.config.ts`, meta in the layout.** `Permissions-Policy: tools=(self)` on `/(.*)`. The `Origin-Trial` header on `/(.*)` and the meta tag both come from `NEXT_PUBLIC_WEBMCP_OT_TOKEN`; Chrome accepts either, and the header covers static files should any be added later. The token stays in Vercel's environment; `.env*` files are git-ignored and the README tells the owner where to set it.

**D6. vitest + jsdom + Testing Library, not `bun test`.** The library's own tests and its testing fake are exercised under jsdom; matching the runner keeps one mental model across the two repos. `test/setup.ts` installs the fake from `model-context/testing` per test where needed rather than globally, so tests that assert the `none` state still can.

**D7. Shared chrome as plain components with props, no product knowledge.** `ConfirmDialog` takes `request`, `lookup` (catalog entry by tool name) and `confirmLabels`; `ActivityDrawer` takes `emptyText` and `describeArgs`; `StatusPill` takes `policyBlocked`. Same shapes as the prototype so the tracker port is mechanical.

**D8. A second Vercel Hobby project for this repo.** Created by the owner in the same team (free), root directory `.`, build `bun run build`, `NEXT_PUBLIC_WEBMCP_OT_TOKEN` copied in. Preview and production URLs on `*.vercel.app` until cut-over; the domain moves from the current deployment's project once Handoff and Kickoff reach parity (`qa-drivers` owns the cut-over checklist). Alternative: repoint the existing project now, which would take the live site down while the products are rebuilt.

## Tools

The shell registers no tools.

| name | scope | reads/writes | confirms | withheld |
| --- | --- | --- | --- | --- |
| (none) | | | | |

## Storage

The shell stores nothing. Products own their keys (`handoff-tracker:v1`, `kickoff:v1`).

## Third-party packages

| package | version | license | role |
| --- | --- | --- | --- |
| next | 16.3.3 | MIT | framework |
| react, react-dom | 19.2.8 | MIT | UI |
| typescript | 5.9.x | Apache-2.0 | types |
| eslint, eslint-config-next | 9.x / 16.3.3 | MIT | lint |
| vitest | 4.x | MIT | tests |
| jsdom | 27.x | MIT | DOM for tests |
| @testing-library/react | 16.3.x | MIT | component tests |
| model-context, react-model-context | 0.0.0 (vendored tarballs) | MIT | the library |
| Shantell Sans, Albert Sans, DM Mono (next/font/google) | — | OFL 1.1 | fonts |

## Risks / Trade-offs

- [Vercel's Bun may be older than the lockfile's format] → pin `packageManager: bun@1.4.0`; if the hosted install rejects `bun.lock`, set Vercel's install command to `bun install --frozen-lockfile` with the matching `BUN_VERSION`, and as a last resort commit a lockfile written by the version Vercel runs.
- [Two copies of React through the tarball] → the packages declare `react`/`react-dom` as peers only; `bun pm ls` is checked in a test task and the app's first render is watched for the invalid-hook-call error.
- [The current deployment's localStorage state on the same origin] → the products' codecs tolerate older shapes; the site never reads a key it did not write the codec for.
- [Fonts need network at build] → `next/font/google` downloads at build; Vercel has network; offline local builds fall back to the system stack the CSS declares.
- [Origin trial expiry] → the trial covers Chrome 149–156; the README states the flag as the stable path.

## Migration Plan

1. Land tooling, vendoring and headers (nothing user-visible changes).
2. Land the layout, theme and shared chrome with a placeholder home.
3. Create the Vercel project and deploy a preview; verify headers with `curl -I`.
4. The domain moves in `qa-drivers` after parity. Rollback: the current deployment keeps serving the domain until then.

## Open Questions

- Whether `model-context-auto` is vendored now or only when a product uses it (the sync script takes a package list; default is the two the products import).

## Deviations

- 2026-08-29 (1.1): the vitest config is `vitest.config.mts`, not `vitest.config.ts`. The app's `package.json` has no `"type": "module"`, so Vite's native config loader reads a `.ts` config as CommonJS and warns on its ESM syntax; the `.mts` extension settles the format without turning the whole app into an ESM package. Contents and role are the ones the task names.
- 2026-08-29 (1.2): the library repository beside this one is `../model-context`, not `../react-model-context`; that second checkout is the prototype. `scripts/sync-packages.ts` builds and packs `../model-context/packages/{model-context,react-model-context}`. The behaviour the spec describes is unchanged.
- 2026-08-29 (1.2): `package.json` also carries an `overrides` entry per vendored package. A packed package names its siblings by exact version (`bun pm pack` resolves `workspace:*`), so without the override `bun install` would look `model-context@0.0.0` up in a registry instead of using the tarball.
- 2026-08-29 (1.2): `scripts/sync-packages.ts` drops each vendored package's entry from `bun.lock` and its extraction from Bun's cache before `bun install`. Bun keys a `file:` tarball's cache entry by the path it was read from and keeps the integrity it first recorded for it, so a repack that keeps the version (every library change, since the packages sit at 0.0.0) would install the previous contents locally and leave the lockfile attesting bytes that no longer exist — a clean clone's `bun install --frozen-lockfile` then fails the integrity check. Dropping both makes the next install record the new hash, which is the refresh D2 describes.
- 2026-08-29 (3.1): `globals.css` ports the tokens the shell and the panel actually read, not the whole `:root` of the prototype. Its sticky-note palette, board surface and note shadows belong to a product the site does not have; Kickoff adds its own accents on top, as D3 says. The grid's middle row is `.app-main` rather than the prototype's `.board`, since the row holds whichever product the route renders.
- 2026-08-29 (3.5): the placeholder home mounts the activity drawer alongside the header, nav, pill and panel the task names. The `.app` grid keeps a row for the strip and `siteLayout(narrow, drawerExpanded)` rests the panel's bottom edge on it, so the frame is only upright with all five.
