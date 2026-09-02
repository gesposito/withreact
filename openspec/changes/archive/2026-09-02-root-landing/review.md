# root-landing — adversarial review

Reviewed `git diff main...root-landing` (5 commits) against `openspec/config.yaml`,
the change's `proposal.md` / `design.md` / `tasks.md` / `specs/**`, and the base
`site-shell` and `tracker-links` specs. Gates on the branch as reviewed: `lint` 0, `typecheck` 0, `test` 0 (55 files,
643 tests), `build` 0 (all 9 routes static, `/` included). Gates after the fixes
below: `lint` 0, `typecheck` 0, `test` 0 (55 files, **644** tests), `build` 0.

Severity: **H** ships visibly wrong · **M** wrong but survivable · **L** cosmetic
or doc-only.

---

## H1 — The wordmark is painted under the products nav at phone widths (`/`, `/kickoff`)

`src/app/globals.css:171` (`.brand { min-width: 0 }`, `flex: 0 1 auto`) with
`src/app/globals.css:161` (`.top { display: flex }`).

Measured against `bun run dev`, Chrome for Testing 152, `getBoundingClientRect`:

| route | width | `.brand` box | `.brand-name` right edge | `.site-nav` left edge |
| --- | --- | --- | --- | --- |
| `/` | 390 | 14 → 100 (86px) | 139 | 114 (**25px overlap**) |
| `/kickoff` | 390 | 14 → 35 (21px) | 139 | 51 (**88px overlap**) |
| `/kickoff` | 430 | 14 → 47 (33px) | 139 | 63 (**76px overlap**) |
| `/handoff` | 390 | 14 → 139 (125px) | 139 | 149 (fine) |

`.brand-name` is `white-space: nowrap` inside a `min-width: 0` flex item with no
`overflow`, so the box shrinks and the glyphs keep their width: "withreact" is
drawn straight through the nav pill. `/handoff` survives because `.tk-top` wraps
at `max-width: 720px` (`globals.css:1926`) and drops the pill's label; `.kk-top`
and the new `.ldTop` have no such rule.

Failure scenario: a judge opens `https://webmcp.withreact.com` on a phone and the
first thing the front door shows is the site's own name overprinting its nav.

**Fixed** — two shared header rules in `globals.css`: at `max-width: 720px`
`.brand` and `.site-nav` stop shrinking, the nav's links tighten to
`padding: 0 10px` / 13px, and `.top.kk-top` brings its gap down to the site's;
at `max-width: 480px` the status pill shows its dot alone (its client still
named by the button's `aria-label`). Nothing is deleted — the tracker's own
`.tk-top` pill rules stay, because it drops its label earlier to make room for
the sprint form.

Verified with Chrome for Testing 152 at 390x844 and 430x932 on `/`, `/handoff`
and `/kickoff` — `.brand` is 125px on all six, `.brand-name` ends at 139 and the
nav starts at 149/153 — and scanned at 360, 390, 430, 480, 481, 600, 720, 721,
900, 1000, 1100, 1199, 1200 and 1440 for a clipped wordmark, an overlapped nav,
a `.top-right` past the viewport and a horizontal document scroll. Screenshots:
`scripts/qa/reports/root-landing/review-{landing,handoff,kickoff}-{390x844,430x932}.png`.
The tracker's header keeps its sprint form, help and menu buttons on its second
line at both widths.

## H2 — The landing's numbers strip is stale

`src/app/page.tsx:41-46`. `635` site tests against 643 on the branch before this
review, and `18` spec-first changes when `openspec/changes/archive/` holds 18 and
`root-landing` archives before deploy, making 19.

Failure scenario: the page's only quantitative claim about the work is wrong on
the day it is judged, and it is the number a judge could check by cloning.

**Fixed.**

## M1 — The tracker-links delta's new scenario is proven only at the label function, never at a card

`openspec/changes/root-landing/specs/tracker-links/spec.md:16-19` says *"GIVEN an
item linked to `/handoff` WHEN **its card renders** THEN the link reads
`Handoff`"*. The only assertion for it is `test/tracker/catalog.test.ts:81`,
`expect(routeLabel("/handoff")).toBe("Handoff")` — the pure function, not a
card. `test/tracker/queue.test.tsx:213` is the card-render test and only covers
`/kickoff#page`.

Failure scenario: a card that stops calling `routeLabel` (or calls it with the
raw `app` including a fragment) keeps every test green.

**Fixed** — the card-render test now also renders an item linked to `/handoff`.

## M2 — The landing page has no hydration check

`test/landing.test.tsx:110-121` renders the page with `renderToString` and
asserts the markup, but never hydrates it. `site-shell`'s *"Server render
registers nothing"* scenario requires *"the rendered HTML matches the first
client render (no hydration warning)"*; the only test that does that is
`test/shell.test.tsx:97` and it hydrates `@/app/handoff/page`, not `/`.

The landing does carry the one component that could mismatch: `StatusPill`'s
`useSyncExternalStore` has a server snapshot of `"unknown"` and a client snapshot
of `registry.client` (`src/components/StatusPill.tsx:43-44`).

Failure scenario: the page a judge lands on logs a recoverable hydration error
and the pill flickers, and nothing catches it.

**Fixed** — the server-render scenario now hydrates and asserts
`onRecoverableError` was never called. (It passes: React uses the server snapshot
for the hydration render. The behaviour is now pinned.)

## M3 — Mono section labels on `--bench` are 3.7:1, under WCAG AA

`src/app/landing.module.css:141-151` (`.ldLabel`, 11px, `--muted` #767a6e on
`--bench` #ecede5) — contrast **3.73:1**, against 4.5:1 required for text under
18.66px. Same pair at `.ldStep::before` (`:178`) and `.ldFootInner` (`:387`).

These are the landing's `<h2>`s, so the page's whole structural skeleton is the
part that is hardest to read.

**Not fixed, deliberately.** `--muted` on `--bench` is the site's existing
eyebrow pattern (`.eyebrow`, `globals.css:186`; `.tk-queue-sum`, `:1308`), chosen
for the landing on purpose (`design.md`, "Section labels are the existing eyebrow
pattern"). The two ways to fix it are a site-wide `--muted` darkening (≈#676b5f
reaches 4.63:1) on the evening of a freeze, or restyling the landing — and the
brief for this pass excludes restyling. Flagged for the owner as the one
accessibility debt the change inherits rather than introduces.

## M4 — `scripts/qa/tabs.mjs` still calls the root "the tracker"

`scripts/qa/tabs.mjs:325-329`: the comment reads *"the tracker takes the front
once both editors have landed"* and the code is `await openTab("/")`. After the
move `/` is the landing page. The run still works — the tab is only used as a
page in front and as a same-origin reader of `kickoff:v1` — but the comment now
describes something the code does not do, which the repo's own rule forbids
(`CLAUDE.md`: "Comments describe the code, not the diff"). Task 1.2 named only
`tracker.mjs` and `devtools-mcp.mjs`, so this driver was missed.

**Fixed** — comment corrected; the route stays `/`, which is the better front tab
now that it registers no tool of its own.

## L0 — The tracker's wordmark overlaps its nav between 721px and 799px

Pre-existing, outside this change's diff, and left alone. `.tk-top` wraps only at
`max-width: 720px` (`globals.css:1926`), so from 721px the tracker's header is
one line again while `.top-right` still carries the sprint form, the pill *with*
its label, help and menu (446px). `.brand` measures 60px at 721 and reaches its
full 125px only at 800.

Extending the new `flex: none` to `max-width: 1199px` was tried and rejected: it
trades the overlap for a horizontal scrollbar on the whole document at 721-779
(measured), which is worse. The honest fix is to raise the tracker's own wrap
breakpoint to 800, which drags the rest of its phone block (hidden sprint
minutes, the workers mask, the queue-head padding) up with it — too much
re-tuning of a shipping product on the evening of a freeze, for a viewport band
(a 721-799px window) no judge is likely to use. Worth a change of its own after
Sep 21.

## L1 — A stale test name claims the old route

`test/tracker/catalog.test.ts:77`: *"Scenario: Link label — /kickoff/page reads
Kickoff · Page and **/ reads Handoff**"*, while the body asserts `/handoff`.
A failing run would print the wrong route.

**Fixed.**

## L2 — Kickoff's tab links are announced with a leading "·"

`src/app/landing.module.css:299` puts the separator in `.ldTab + .ldTab::before`.
Generated content counts toward the accessible name, so the Plan, Diagram and
Page links are named "· Plan", "· Diagram", "· Page".

**Fixed** — `content: "·" / ""` gives the pseudo-element an empty alternative
text, keeping the glyph and dropping it from the name. No markup change. A
browser without the alternative-text syntax drops the whole declaration, so the
worst case is a separator that does not draw.

## L3 — `list-style: none` removes list semantics in WebKit

`src/app/landing.module.css:166` (`.ldSteps`, an `<ol>`) and `:361` (`.ldNums`, a
`<ul>`). Safari/VoiceOver drop the list role when the marker is removed, so the
"three steps in that order" scenario is not what a VoiceOver user hears.

**Fixed** — explicit `role="list"` on both, which is inert everywhere else.

## L4 — `routeLabel("/handoff#brief")` reads "Handoff · Brief"

`src/lib/routes.ts:42-44`: a fragment is looked up in `PANE_LABEL` for *any*
product, so an item an agent links to `/handoff#page` is labelled as if Handoff
had a Page pane. Behaviour predates this change (the same held for `/#page`), and
nothing on the site writes such a link, but the move gives `/handoff` a real
route and makes the shape reachable.

**Left.** Changing the label function's contract is out of scope for this change
and would need its own spec scenario; noted for a later change.

## L5 — Two links named "withreact" on the landing

`src/app/page.tsx:63` (brand → `/`) and `:205` (footer → the site repository).
Same accessible name, different destinations.

**Left** — both are conventional (a wordmark home link and a repository credit),
the destinations are distinguishable in context, and no test resolves a link by
that name.

## L6 — The change's own docs count 18 headline selectors; there are 17

`proposal.md:22`, `design.md:3`, `tasks.md` 3.1. `globals.css` has 18
`--font-display-stack` occurrences, one of which is the declaration itself
(`:46`); 17 selectors consume it, on `main` as well as here.

**Fixed** — the three documents now say 17.

---

## Checked and clean

- **Every `site-landing` scenario traces to code and to a test.** Above the fold
  → `page.tsx:57-71` / `landing.test.tsx:63-72`. Steps in order → `page.tsx:88-110`
  / `landing.test.tsx:74-87`. Primary actions → `page.tsx:73-81` /
  `landing.test.tsx:92-96`. Every route reachable → `page.tsx` + `KICKOFF_TABS` /
  `landing.test.tsx:99-107`. Frame present, registry empty → `LandingHeader.tsx` /
  `landing.test.tsx:112-123` (`fake.tools()` empty, `calls.register` empty).
  Server render → `landing.test.tsx:125-135`, extended by M2.
- **`site-shell` ADDED "Site nav and routes"**: `SiteNav.tsx:14-23` with
  `test/site-nav.test.tsx` covering `/kickoff`, `/handoff`, below `/handoff`, and
  the new "neither current on `/`" case. REMOVED "Site nav between products" —
  the old "Handoff is the landing page" scenario is gone from the tests, replaced
  by `test/shell.test.tsx:135` ("makes /handoff the Handoff page").
- **"Two faces only"**: `layout.tsx:4` loads two faces; `test/layout.test.tsx:36-39`
  asserts the two variables are on `<html>` and `--font-display` is not;
  `test/theme.test.ts:25-28` asserts the headline token resolves to the body
  stack and `--track-head` is declared.
- **Route move completeness.** `git grep` finds no remaining code, test, driver,
  doc, seed or config reference placing the tracker at `/` other than M4.
  `public/seed/handoff.json` carries `/handoff` on both linked site items and a
  new `t29` for this change; `scripts/seed-from-openspec.ts:48` follows.
  `openspec/config.yaml:20`, `README.md`, `CLAUDE.md`, `docs/qa/*.md` all read
  `/handoff`.
- **`PRODUCT_LABEL` / `routeLabel`.** `/` → `"/"` (unknown route shows its own
  path, so it can never borrow a product's name); `/handoff` → `Handoff`;
  `/handoff#x` for an unknown `x` → `/handoff#x`; `/nowhere` → `/nowhere`.
  Covered by `test/tracker/catalog.test.ts:77-95`. The one gap is L4.
- **Landing accessibility.** Exactly one `<h1>`; `header` / `main` / `footer`
  give banner, main and contentinfo (the wrapping element is a `div`, which is
  not sectioning content); every `<section>` is named through
  `aria-labelledby`; the global `:focus-visible` outline (`globals.css:112`)
  applies, with `.ldPrimary:focus-visible` recoloured against the accent
  (`landing.module.css:110`); every link has a text name.
- **Wording rules.** No "no code", "any React app", "real-time" or "multi-user"
  anywhere in the change. The subhead carries "shared in the tab by every caller
  of its tools" verbatim; the headline and README carry "one import and one
  wrapper". No install command. Names as written: Tiptap, Excalidraw, Puck,
  react-big-calendar, `chrome-devtools-mcp`, `page.webmcp`.
- **Numbers the page states are true.** `/auto.js` is 52,131 bytes ("52 KB",
  under the spec's 64 KB); "10 tools on an empty queue, 14 with the sample"
  matches `openspec/specs/tracker-tools/spec.md:134`.
- **No private paths or plan names** in any tracked file (`/Users/`, `~/.claude`,
  `reference.md` as a source — the only hits are the git-ignore rule and the
  two policy sentences that name the convention).
- **`target="_blank"`** on all three external links, each with
  `rel="noreferrer noopener"` (`page.tsx:77,201,205`).
- **No tool registered on `/`** — the page is a server component, `LandingHeader`
  is the only client component and mounts `SiteNav` + `StatusPill`, neither of
  which registers anything. Proven by `fake.tools()` and `fake.calls.register`.
- **`test/attribution.test.ts` is a tightening.** Before, a dependency satisfied
  the test by appearing in *any* `|`-row anywhere in the README — including the
  products table. Now the search starts at `## Attribution` (the only such
  heading, `README.md:338`) and runs to the end, so it still covers the
  `### The panes and their editors` sub-table, and every dependency must appear
  there *with* a licence cell (the `/\|\s*(MIT|Apache-2\.0|OFL 1\.1|…)\s*\|/`
  assertion is unchanged). If the heading ever disappears the slice is empty and
  every dependency fails — the safe direction. The new `| /` | **Landing** |` row
  sits in the products table at `README.md:15`, *above* `## Attribution`, so it
  cannot stand in for a missing attribution. Verified: all dependencies still
  pass.
- **Typography.** 17 selectors on `--font-display-stack`, all at weight 700 or
  unset; no `font-weight: 800` survives anywhere in `src/`, so nothing asks
  Albert Sans for a weight the layout does not load (400/500/600/700). No file
  references the removed `--font-display` variable class except the
  `layout.test.tsx` assertion that it is gone. README attribution row reads
  "Albert Sans, DM Mono".
- **Build hygiene.** No stray files: the working tree is clean apart from
  `scripts/qa/reports/` (git-ignored) and this review file. No commit on the
  branch carries an attribution trailer.

---

## Fix commits

| commit | what |
| --- | --- |
| `533fc62` | keep the wordmark off the products nav at phone widths — H1 |
| `32ebe93` | set the landing's numbers to the run and the archive they describe — H2 |
| `27fbd0d` | keep the landing's lists lists and its tab links named by their tab — L2, L3 |
| `e672c5d` | hydrate the landing in its test, render a card linked to `/handoff`, name the route the tabs run opens — M1, M2, M4, L1 |
| `5e830e6` | count the headline selectors right and tick the tasks that are done — L6, tasks 1.1, 1.2, 2.1, 3.1, 3.2 |

Tasks 4.1 (the four gates) and 4.2 (deploy and live check) are left unticked:
4.1's gates pass here but the task belongs to the deploy run, and 4.2 has not
happened.
