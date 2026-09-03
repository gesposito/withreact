## Why

The landing's footer states three build counts (library tests, site tests,
archived changes) and the How-it-works aside states the deriver bundle's size.
The owner decided on 2026-09-03 that the entry claims no such counts anywhere:
they date the moment they are typed, they are the one line on the page a judge
cannot verify from the page itself, and the demo prompts and the submission text
have already dropped them. The page should say the same things everywhere.

## What Changes

- The footer's second row loses the counts line; the challenge line stays.
- The aside on the script tag and bookmarklet loses "52 KB"; `/auto.js` stays
  named.
- `test/landing.test.tsx` gains a scenario pinning the decision: the page's text
  carries no test count, change count or kilobyte figure.
- The CSS for the counts line and its spacer goes with them.

No spec-level behaviour changes: `site-landing` names neither the counts nor
the size, and every requirement it does name (the ordered steps, the script tag
and bookmarklet path, the routes, the empty registry) is untouched — hence
`skip_specs: true` in `.openspec.yaml`.

## Capabilities

No capability changes.

## Non-goals

No other copy change on the landing; nothing on `/handoff` or `/kickoff`; no
seed change inside this change (the build-plan seed is refreshed after the
archive, as for every change); no design change beyond the removed line and
figure.

## Demo beat

A judge opens the bare URL and reads a page that argues the entry without a
scoreboard: the wrapper beside what the agent can see, how it works, the two
demos, and a footer that names the repositories and the challenge.

## Impact

`src/app/page.tsx`, `src/app/landing.module.css`, `test/landing.test.tsx`.
