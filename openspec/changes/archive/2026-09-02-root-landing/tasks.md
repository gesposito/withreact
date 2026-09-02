## 1. Handoff moves to /handoff

- [x] 1.1 Move the tracker page to `src/app/handoff/page.tsx`, point `PRODUCTS` at `/handoff`, drop the root special case in `isCurrent`, read `Handoff` for a `/handoff` link label, and follow the route in `test/site-nav.test.tsx`, `test/shell.test.tsx`, `test/tracker/app.test.tsx`; verify `bun run test` and `bun run build` pass (the root 404s until 2.1)
- [x] 1.2 Point `scripts/qa/tracker.mjs` and `scripts/qa/devtools-mcp.mjs` at `/handoff`; update `README.md`, `CLAUDE.md`, `docs/qa/*.md` and `openspec/config.yaml` so no text places the tracker at `/`; verify `bun run test` passes and `grep -rn` for the old route in those files is empty

## 2. The landing page

- [x] 2.1 Build `src/app/page.tsx` with the landing copy, a `LandingHeader` over `SiteNav` and `StatusPill`, its CSS in `globals.css`, and metadata; add `test/landing.test.tsx` for the site-landing scenarios (first heading, code block, ordered steps, the six routes, the two primary actions, empty registry on settle, server render); verify `bun run test` and `bun run build` pass

## 3. Two faces

- [x] 3.1 Remove Shantell Sans from `src/app/layout.tsx`, make `--font-display-stack` resolve to Albert Sans with `--track-head`, retune the 17 selectors on that stack, the help button among them, set the landing's section labels in the eyebrow pattern, update `test/layout.test.tsx` and the README attribution row; verify `bun run test` and `bun run build` pass
- [x] 3.2 Screenshot `/`, `/handoff` and `/kickoff` at 1440 and 390 against `bun run dev` with Puppeteer and check the brand name, lane titles and pane titles for wrapping; verify the screenshots are saved under `scripts/qa/reports/root-landing/` and reviewed

## 4. Gates, deploy, live check

- [ ] 4.1 Run `bun run lint`, `bun run typecheck`, `bun run test`, `bun run build`; verify every command exits 0
- [ ] 4.2 Deploy to production, `curl -sI` the three routes for 200 and the tools policy header, run `QA_URL=https://webmcp.withreact.com bun run qa:tracker`, then move the recording driver's Handoff URL to `/handoff` and verify `run.mjs --check --no-record` passes
