Estimate: 7 h

## 1. Tooling

- [x] 1.1 Add vitest 4, jsdom 27, @testing-library/react 16.3 and `test`/`typecheck` scripts with `vitest.config.ts` (jsdom, `test/setup.ts`); verify `bun run test` runs a smoke test that installs the fake from `model-context/testing` and reads `document.modelContext` (`test/smoke.test.ts`) — 0.5 h
- [x] 1.2 Write `scripts/sync-packages.ts` (build sibling, pack, replace old tarballs, rewrite `file:` deps, `bun install`, `MANIFEST.json`, `--check`, absent-sibling guard) and add `sync-packages` script; verify by running it, then `bun install --frozen-lockfile` and `bun run typecheck` on a file importing `react-model-context` (`test/vendoring.test.ts` reads the manifest and `node_modules/react-model-context/package.json`) — 1.5 h
- [x] 1.3 Add `.gitignore` entries (`.env*`, `scripts/qa/reports/`, `.cache/`) and commit-safe `vendor/`; verify `git status` shows the tarballs and manifest as tracked — 0.25 h

## 2. Headers

- [x] 2.1 `next.config.ts`: `Permissions-Policy: tools=(self)` on `/(.*)` and the conditional `Origin-Trial` header; verify with `test/headers.test.ts` calling the exported `headers()` with and without the env var, and `curl -I` on `next start` — 0.5 h
- [x] 2.2 Root layout: fonts via `next/font/google`, the conditional `origin-trial` meta tag, `Providers` with `ModelContextProvider` + `AgentProvider`; verify `test/layout.test.tsx` renders the meta only when the token is set and `bun run build` passes — 0.75 h

## 3. Theme and shared chrome

- [ ] 3.1 Port the prototype's tokens, `color-scheme: light`, `.app`/`.top`/`.drawer`/`.howto`/dialog rules into `globals.css` and the panel theme/layout helpers into `src/lib/panel-config.ts`; verify `bun run build` and a snapshot-free `test/theme.test.ts` that the theme object maps every panel token to a `var(--…)` — 1 h
- [x] 3.2 Port `ConfirmDialog` (decline first, 400 ms arming, reason field, confirm labels); verify `test/confirm-dialog.test.tsx`: decline with reason answers `{ confirmed: false, reason }`, confirm is disabled before 400 ms — 1 h
- [x] 3.3 Port `ActivityDrawer` with `emptyText`/`describeArgs`; verify `test/activity-drawer.test.tsx` with the fake: one call with `touched: ["t4"]` renders a row naming the tool and "touched t4" — 0.75 h
- [ ] 3.4 Port `StatusPill` (Chrome / ChatGPT / polyfill / none / blocked, popover naming `enable-webmcp-testing` and the ChatGPT desktop app) and write `SiteNav` (Handoff `/`, Kickoff `/kickoff`, `aria-current`); verify `test/status-pill.test.tsx` and `test/site-nav.test.tsx` — 0.75 h
- [ ] 3.5 Placeholder home at `/` using the header, nav, pill and panel with an empty catalog (replaced by `handoff-tracker`); verify `bun run build` and a navigation test that the registry survives a client-side route change (`test/shell.test.tsx`) — 0.5 h

## 4. Docs and hosting

- [ ] 4.1 README: products and routes, flag and ChatGPT desktop instructions, scripts, where the token is set, attribution list; verify `test/attribution.test.ts` that every `dependencies` entry is named in the README — 0.5 h
- [ ] 4.2 Owner creates the Vercel Hobby project (root `.`, build `bun run build`, token env); deploy a preview and verify `curl -I` shows `Permissions-Policy` and `Origin-Trial` on the preview URL; record the preview URL in the README — 0.5 h (owner-assisted)
