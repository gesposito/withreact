## Why

Every product needs the same frame before the first one can land: one WebMCP registry and collaboration layer for the site, a way to move between Handoff and Kickoff, the headers Chrome needs before `document.modelContext` exists, the vendored library, and the shared chrome that carries the entry's argument. The fresh Next app has none of it; doing it first lets each product add only its own store, tools and views.

## What Changes

- Root layout with one `ModelContextProvider` and one `AgentProvider`, so tools, the activity feed and the presence signal are shared site-wide; each product mounts its own `<AgentPanel>` with its catalog.
- The prototype's tokens and fonts (Shantell Sans, Albert Sans, DM Mono) ported into `globals.css`; plain CSS, one light theme.
- A nav in every header: Handoff `/`, Kickoff `/kickoff`, current marked. `/` is a placeholder until `handoff-tracker` lands.
- Shared chrome ported from the prototype: `ConfirmDialog` (decline first, 400 ms arming, decline reason relayed), `ActivityDrawer`, `StatusPill`, `useNow`/`useNarrow`, panel theme and layout helpers.
- `bun run sync-packages`: packs the sibling repo's packages into `vendor/*.tgz`, rewrites the `file:` dependencies, refreshes the lockfile, writes `vendor/MANIFEST.json`.
- `next.config.ts`: `Permissions-Policy: tools=(self)` always, and the `Origin-Trial` header plus meta tag when `NEXT_PUBLIC_WEBMCP_OT_TOKEN` is set.
- Test tooling (vitest, jsdom, Testing Library) with the library's testing fake; README with products, flag instructions and the attribution list.
- A second Hobby Vercel project for this repo; the domain moves at cut-over (see `qa-drivers`).

## Non-goals

- Product UI or tools: Handoff and Kickoff are their own changes.
- `/auto`, `/derived`, the hosted TodoMVC and the standalone bundle: they stay on the current deployment.
- Publishing the packages to npm; dark theme; i18n; analytics; server functions.

## Demo beat

A judge opens the site: the status pill reads `Chrome` (or `none`, naming the flag), the nav lists both products, and the panel at the edge already shows what the agent can see. The frame every beat plays in.

## Capabilities

### New Capabilities
- `site-shell`: root layout, single registry, nav, theme, shared chrome, test tooling, README.
- `package-vendoring`: how the unpublished packages reach this repo and Vercel, and how a library change propagates.
- `agent-headers`: the headers and meta Chrome needs, and what the person sees when the API is missing or blocked.

### Modified Capabilities
- none

## Impact

- New: `src/app/{layout,providers,globals.css}`, `src/components/{SiteNav,ConfirmDialog,ActivityDrawer,StatusPill}.tsx`, `src/lib/*`, `scripts/sync-packages.ts`, `vendor/`, `vitest.config.ts`, `README.md`.
- Changed: `next.config.ts`, `package.json`, `.gitignore`.
- Vercel: a new Hobby project; the token set by the owner; the domain stays on the current deployment's project until cut-over.
