Estimate: 13 h

## 1. Model and store

- [x] 1.1 Port `src/tracker/lib/tracker.ts` (statuses, priorities, actors, ids, actions, `ALLOWED_FROM`, `validate`, `reduce`, queue helpers, sample, codec) with `Item.app` and `validateApp`; verify `test/tracker/model.test.ts` walks every transition from every status, the input rules, the codec round trip and the sample (the prototype's 258 checks, plus the `app` rules) — 2 h
- [x] 1.2 Port `src/tracker/lib/store.tsx` (external store, hydrate after mount, write-back, storage errors ignored) and add the first-load seed import; verify `test/tracker/store.test.tsx`: first render empty, stored tracker appears after mount, seed fetched only when the key is absent — 1 h
- [x] 1.3 Port `results.ts`, `format.ts`, `catalog.ts` (with `item.link` and `tracker.load_seed` withheld) and `src/lib/routes.ts` (route → label map); verify `test/tracker/catalog.test.ts` (result lines, labels for `/kickoff#page`) — 0.75 h

## 2. Tools

- [x] 2.1 Port the schemas and the core tools (`item.create` with `app`, `item.claim`, `item.progress`, `item.request_review`, `item.block`, `item.reprioritize`, `tracker.archive_done`) and `tracker.snapshot`; verify `test/tracker/tools-core.test.tsx` with the `chrome152` fake: 10 tools at load, typed errors, single-item result shape, touched ids, `as` attribution, claim asks only on the person's item, decline reason relayed, snapshot shape and withheld names — 2 h
- [x] 2.2 Add `item.link`; verify `test/tracker/tools-link.test.tsx`: sets, clears, refuses external, leaves the note, appears in the snapshot — 0.5 h
- [x] 2.3 Port the review and blocked scopes; verify `test/tracker/tools-scopes.test.tsx`: unregistered while off on `chrome152`, `SCOPE_INACTIVE` on the `chatgpt` preset, 14 tools with the sample, approve declined keeps the item in review, `blocked.list` carries the thread — 1 h
- [x] 2.4 Port `SprintForm` with `useAgentSubmit` (`sprint.start`); verify `test/tracker/sprint-form.test.tsx`: agent submit answers `{ ok, name, minutes, endsAt }`, invalid fields answer `INVALID_INPUT`, human submit starts the clock — 0.75 h

## 3. Views

- [x] 3.1 Port `TrackerHeader` (sprint pill, status pill, nav, how-to button, menu with "Load the build plan"), `Workers`, `EmptyState` (build plan, sample, how-to) and `HowTo`; verify `test/tracker/header.test.tsx` and `test/tracker/workers.test.tsx` (machine chip appears after an `as` call) — 1.25 h
- [x] 3.2 Port `Queue` (lanes, folded done, composer, glow) and `ItemCard` (buttons from `validate`, inline fields, close/reopen only here) with the app link and the per-app chips; verify `test/tracker/queue.test.tsx` (lane order, buttons on a blocked item, close via the card, link label, app chip filter) — 1.75 h
- [x] 3.3 Port `activity.tsx`, `TrackerApp` (panel with the catalog, drawer, confirm host with labels, seed-replace confirmation) and `src/app/page.tsx`; verify `test/tracker/app.test.tsx` (panel groups and tags, archive dialog label) and `bun run build` — 1 h

## 4. Seed

- [x] 4.1 Write `scripts/seed-from-openspec.ts` (both repos, task counting, archive detection, priority and app maps, deterministic order, sibling-missing guard) and the `seed` script; verify `test/tracker/seed.test.ts` on fixture change folders (partial, complete, archived, missing sibling) and run it to commit `public/seed/handoff.json` — 1.25 h
- [ ] 4.2 Styles: port the `tk-*` rules and add the link and app-chip rules; verify visually at 1440 and 390 px in `next dev` and that `bun run build` passes — 0.5 h

## 5. Proof

- [ ] 5.1 Run the page.webmcp driver (from `qa-drivers`, or the prototype's machine-agent driver pointed at `next dev`) against `/`: 10 tools at load, 14 with the sample, `item.claim` as "Claude Code" then `item.progress`, chip and card read back; record the counts in the README's Handoff section — 0.25 h
