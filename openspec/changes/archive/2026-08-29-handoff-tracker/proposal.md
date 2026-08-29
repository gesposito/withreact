## Why

Handoff is the hub of withreact: a work tracker shared in the tab by every caller of its tools — the person at the keyboard, the browser's agent, and machine agents reaching the open tab through DevTools — where agents are workers and the person prioritises, unblocks and closes. Building it first gives the entry its home page and, with two additions, a way to follow the build itself.

## What Changes

- The model ported from the prototype (statuses, priorities, actors, notes, sprint, transition table, `validate` + `reduce`, codec, sample) with its 258 transition checks as a vitest suite, and the store hydrated from `handoff-tracker:v1` after mount.
- The tool set: `tracker.snapshot`, `item.create/claim/progress/request_review/block/reprioritize`, `tracker.archive_done`, the `sprint.start` declarative form, the `review.*` and `blocked.*` scopes; `item.close` and `item.reopen` withheld; every mutation attributable to a machine agent with `as`.
- The views: header, workers strip, queue in lane order with the person's buttons, cards, activity drawer, how-to, empty state, and the panel's catalog.
- **New — links:** an item may carry `app`, a site-relative route (`/kickoff#brief`); the card renders it as a link, `item.create` accepts it, `item.link` sets it, the snapshot lists it.
- **New — seed:** `scripts/seed-from-openspec.ts` writes `public/seed/handoff.json` from both repos' OpenSpec changes (one item per change; status from task completion and archive state; app links for this repo's); the tracker imports it on first load when nothing is stored, and "Load the build plan" reloads it behind a confirmation.

## Non-goals

- Syncing state between tabs or devices; "shared" means shared by the callers of this tab.
- Tools for closing, reopening or seeding: they stay the person's.
- Kickoff-side anchors (the room owns what `#brief` resolves to); reading task progress live from disk.

## Demo beat

The person asks what is on the tracker; the agent reads the snapshot, claims an item, notes progress and sends it to review — cards glow and the review lane's tools appear in the panel. The agent proposes approving; the person declines with "check the imports first" and the agent quotes it back. In a terminal, a coding agent claims another item as "Claude Code" and a dark chip joins the workers strip.

## Capabilities

### New Capabilities
- `tracker-state`: statuses, priorities, actors, items, notes, sprint, transitions, validation, persistence, sample.
- `tracker-tools`: the tool set, its scopes, confirmations, attribution and results.
- `tracker-ui`: what the person sees and can do, and what the panel lists.
- `tracker-links`: the `app` link and the tools and views that carry it.
- `tracker-seed`: the build-plan seed from both repos' changes and how it is imported.

### Modified Capabilities
- none

## Impact

- New: `src/tracker/**`, `src/app/page.tsx` (replaces the placeholder), `scripts/seed-from-openspec.ts`, `public/seed/handoff.json`, `test/tracker/**`.
- Depends on `site-shell` and on the library's hooks, scopes, forms, confirmation host and panel.
- `package.json`: a `seed` script; no new runtime dependency.
