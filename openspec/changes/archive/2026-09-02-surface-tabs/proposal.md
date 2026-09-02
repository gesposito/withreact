## Why

The launch room puts four editors on one page and registers all 21 of their tools at once. An agent asked to draft the brief is handed the vocabulary of the diagram, the page and the plan as well, and the panel — "what the agent can see" — answers with the whole room whatever the person is working on. A browser tab is the unit a caller already points at, so each embedded app should have one: the agent switches to the tab whose tools it needs and sees that app's tools alone.

## What Changes

- `/kickoff/brief`, `/kickoff/diagram`, `/kickoff/page` and `/kickoff/plan` each render the room holding that one editor. `/kickoff` stays the four-pane room.
- A tab registers that surface's tools only — no `kickoff.snapshot`, no `kickoff.focus_pane` — so its panel catalog is that surface's group, its selection scope and what it withholds.
- The room's header carries a nav across Room, Brief, Diagram, Page and Plan, on the room and on every tab, with the current one marked.
- A tab that becomes visible re-reads `kickoff:v1` when storage holds a room ahead of the one in memory, so what another tab wrote is there when the person comes back.
- The empty room on any tab loads the sample into all four editors, so the other tabs are not left empty.
- **BREAKING** the published copy of the Page moves from `/kickoff/page` to `/kickoff/published`; `/kickoff/page` is the Page's tab.
- App links point at the tabs (`/kickoff/<surface>`): the seed generator, the tracker's tool descriptions and its link sample. `/kickoff#<surface>` keeps working and keeps its label.
- `scripts/qa/tabs.mjs` (`bun run qa:tabs`) opens the four tabs on a fresh profile, checks each lists only its own tools, writes once through each, reads all four writes back from `kickoff.snapshot` in the room, and brings the Brief tab back to the front to see the room's write show up in its editor.

## Non-goals

- Changing any surface's tools, their names, their results or what they withhold.
- Splitting the storage key: the four tabs and the room stay one room under `kickoff:v1`.
- Live push between tabs; a tab re-reads when the person comes back to it, not while it is hidden.
- A tab for the tracker, or nav from the tracker to a pane.

## Demo beat

Four browser tabs, one launch. The judge points an agent at the Brief tab: the panel lists five tools, all `brief.*`. It writes a risk. The Page tab is switched to — five tools, all `page.*` — and a block is inserted. Back on `/kickoff` the room shows both writes in one `kickoff.snapshot`.

## Capabilities

### New Capabilities
- `kickoff-tabs`: the per-surface routes, what a tab registers, the nav, freshness across tabs, the sample on a tab, and the published route.

### Modified Capabilities
- `page-surface`: "Publishing is the person's press" reads the published copy at `/kickoff/published`.
- `tracker-links`: the example links and the card's label cover a pane's own tab.
- `tracker-seed`: "App links in the seed" links a surface change to `/kickoff/<name>`.

## Impact

- Added: `src/app/kickoff/{brief,diagram,page,plan}/page.tsx`, `src/app/kickoff/published/page.tsx`, `src/kickoff/components/SurfaceRoom.tsx`, `src/kickoff/components/RoomNav.tsx`, `scripts/qa/tabs.mjs`, `test/kickoff/tabs.test.tsx`.
- Changed: `src/kickoff/components/{Room,RoomHeader,RoomFooter,RoomTools,EmptyRoom}.tsx`, `src/kickoff/lib/{catalog.ts,store.tsx}`, `src/kickoff/surfaces/page/PageView.tsx`, `src/lib/routes.ts`, `src/tracker/{lib/tracker.ts,lib/catalog.ts,components/TrackerTools.tsx}`, `scripts/seed-from-openspec.ts`, `scripts/qa/{tracker,kickoff-page}.mjs`, `src/app/globals.css`, `package.json`, `README.md`, `docs/qa/chatgpt-desktop.md`.
- Unchanged: every surface's tools, `kickoff:v1` and its codec, the room's fragment focus, `public/seed/handoff.json`.
