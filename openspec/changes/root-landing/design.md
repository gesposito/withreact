## Context

Handoff renders at `/` from `src/app/page.tsx`; Kickoff and its editor tabs live under `/kickoff`. The nav is `PRODUCTS` in `src/components/SiteNav.tsx`, with a special case marking `/` current only on itself. The root layout loads three faces through `next/font/google` (Shantell Sans, Albert Sans, DM Mono) and sets one variable class each; `globals.css` uses `--font-display-stack` in 18 selectors (brand name, lane and queue titles, dialog and how-to titles, the help button, pane and hero titles). The QA drivers open the tracker at `${BASE_URL}/`; the recording driver outside the repository opens `${SITE}/`. The deadline freezes the site on 2026-09-03 22:00 CEST. See proposal.md for motivation.

## Goals / Non-Goals

**Goals:**
- One route move with no dangling reference in code, tests, drivers, docs or context.
- A landing page built from the same frame and tokens as the products, server-rendered, static content.
- One text face and one mono face, the headline hook kept so the products' hierarchy survives the swap.

**Non-Goals:**
- A redirect from `/` (the landing is the point of the root).
- Tools on the landing page, a design system rewrite, or any change to the products' behaviour.

## Decisions

- **`/handoff`, no redirect.** The product name is the route, as `/kickoff` already is. A redirect would put the tracker back in front of the explanation. Alternative considered: `/board`; rejected because the nav label is Handoff.
- **The landing page is a server component with the shared client header.** Static markup in `src/app/page.tsx` plus a `LandingHeader` that reuses `SiteNav` and `StatusPill`, so the WebMCP pill works on the landing and the nav is the same element on every page. Alternative: wrap the landing in `AutoTools` so it has tools; rejected as decoration on a page with no state (proposal non-goals).
- **Keep the `--font-display-stack` token, change what it resolves to.** The 18 selectors keep their hook; the token becomes the headline stack (Albert Sans) and gains a tight tracking token `--track-head: -0.02em` applied where the display face carried weight. Renaming the token would touch every selector for no behavioural gain. The layout stops loading Shantell Sans; the test stub for `next/font/google` keeps its export so older imports in tests cannot break.
- **Section labels are the existing eyebrow pattern.** DM Mono 11px, uppercase, 0.14em, `--muted`; the landing uses it for every section heading, so the "tool" reading comes from a pattern the products already have.
- **Landing copy is static and final.** No MDX, no CMS: the page freezes with the site. Links to the repositories point at the GitHub URLs that go public on 2026-09-03; the video link is added when the upload exists.
- **Tests.** `test/site-nav.test.tsx` and `test/shell.test.tsx` follow the route; `test/layout.test.tsx` asserts two font classes; a new `test/landing.test.tsx` covers the site-landing scenarios with the model-context testing fake.

Tools: this change registers no tool. localStorage: none touched (`handoff-tracker:v1` and the room key are unchanged and per origin).

Third-party packages: none added. Fonts: Albert Sans (OFL 1.1) and DM Mono (OFL 1.1) stay; Shantell Sans (OFL 1.1) is removed from the layout and the README attribution.

## Risks / Trade-offs

- [Links that assumed the tracker at `/`] → the landing's primary action opens Handoff; the README, docs, config context and the Devpost testing instructions are updated in this change.
- [The recording driver opens `${SITE}/` for Handoff] → its constant and the `pathname === "/"` filter move to `/handoff` after deploy, then `--check --no-record` proves the tabs resolve.
- [Font metrics change reflows headers] → screenshots of `/`, `/handoff` and `/kickoff` at 1440 and 390 before deploy; brand name and lane titles are the two places where the heavier face could wrap.
- [Freeze] → deploy and live-check tonight; the run tomorrow records the final site.

## Migration Plan

1. Merge and deploy with the usual CLI production deploy.
2. `curl -sI` on `/`, `/handoff`, `/kickoff`: 200 and the tools policy header on each.
3. `QA_URL=https://webmcp.withreact.com bun run qa:tracker` against the live origin.
4. Update the driver's Handoff URL; run `run.mjs --check --no-record`.
Rollback: redeploy the previous production deployment from the Vercel CLI.
