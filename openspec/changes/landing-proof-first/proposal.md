## Why

The landing page ships and reads as a document: one column, a code block with no
frame, section labels and copy. The owner picked the "Proof First" direction out
of the Claude Design project of landing variants, and it argues the entry rather
than describing it — the wrapper and "what the agent can see" sit side by side
above the fold, so a judge sees the whole claim (one import, one wrapper, and the
tool set that comes out of it) before scrolling.

## What Changes

- Restyle `/` to the Proof First layout: a two-line brand with the eyebrow under
  the wordmark, a nav pill labelled "Live demos", a 64px headline, a two-column
  proof grid (a framed `app.tsx` code card beside a panel mock), a full-width
  paper band for How it works with numbered rows, the two demo cards, the three
  callers on coloured rules, and a mono footer.
- `SiteNav` gains an optional leading slot, rendered inside the nav pill before
  the links. The landing passes the "Live demos" label; both products pass
  nothing and render exactly as they do today.
- The panel mock shows Handoff's real tool set, not the landing's (the landing
  registers none). The footer carries the build numbers the design drops.

No spec-level behaviour changes: `site-landing` and `site-shell` keep the
requirements they have, and this change adds none — hence `skip_specs: true` in
`.openspec.yaml`. Everything the `site-landing` spec names (one `h1`, the ordered
steps, the script-tag paragraph, the four editor tabs, the two primary actions,
the six routes, the empty registry) survives the restyle and stays covered by
`test/landing.test.tsx`.

## Capabilities

No capability changes.

## Non-goals

No tools on the landing page; no change to either product's tools, state, storage
or header beyond the nav slot; no new packages; no dark theme; no redirect; no
install command; no new token — the page reads the ones `globals.css` already
defines. The design's own tool list is not ported (it names tools that do not
exist).

## Demo beat

A judge opens the bare URL and, above the fold at 1440, reads "One import and one
wrapper." with the eight-line `app.tsx` on the left and, on the right, the tool
set Handoff actually registers — `tracker.snapshot` read-only, `item.claim` asks
you, `tracker.archive_done` asks you and destructive — with a coding agent's call
under it and the two buttons Open the demo and Read the code.

## Impact

`src/app/page.tsx`, `src/app/landing.module.css`, `src/components/LandingHeader.tsx`,
`src/components/SiteNav.tsx`, `test/landing.test.tsx`, `test/site-nav.test.tsx`.
