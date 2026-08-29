Estimate: 4 h

## 1. Route and shell

- [x] 1.1 Add `src/app/kickoff/page.tsx` (static) rendering a `"use client"` `Room` with header, empty pane grid, footer attribution and the panel mount; verify `bun run build` passes and `/kickoff` renders the header and footer in `src/kickoff/room.test.tsx` (0.5 h)
- [x] 1.2 Add vitest + jsdom + @testing-library/react and the fake preset setup if `site-shell` has not; verify `bun run test` runs `room.test.tsx` green (0.25 h)

## 2. Store and persistence

- [x] 2.1 Implement the room store (`src/kickoff/lib/store.tsx`: reducer, `useSyncExternalStore`, debounced `kickoff:v1` write, version check, revision) and the sample launch; verify `store.test.ts` covers save/restore, unknown-version discard, sample load and revision bumps (0.5 h)
- [x] 2.2 Add "Load the sample launch" and "Start over" (confirmed) to the room; verify `room.test.tsx` shows the empty-room control, loads the sample, and clears `kickoff:v1` after confirm (0.25 h)

## 3. Surface contract

- [x] 3.1 Define `Surface`, `SurfaceAdapter`, `SurfaceHandle` (`ready(adapter)`, `NOT_READY` results, `{ ready: false }` reads), `asSchema` and `recordEdit()` in `src/kickoff/lib/surface.ts`; verify `surface-contract.test.tsx` with a stub surface on `chrome152`: one mount change, NOT_READY before ready, live read after ready, edit record and touched ids, `as` recorded (0.5 h)
- [x] 3.2 Add the selection-scope helper (`<SurfaceSelectionScope>` wrapping `ToolScope` with sticky on the shim); verify `surface-contract.test.tsx` on `chatgpt`: enable once = one change, collapse = no change, NO_SELECTION answer (0.25 h)

## 4. Grid and focus

- [x] 4.1 Add react-grid-layout with `draggableHandle=".pane-header"`, persisted layout, "Reset layout", skeletons for lazy Views; verify `room-layout.test.tsx` persists a moved layout and that a pointer down inside a pane body does not start a drag (0.5 h)
- [x] 4.2 Implement the focus model and `kickoff.focus_pane`; verify `room-focus.test.tsx`: focus follows pointer down, header label and panel tag update, no tool-set change on focus, focus_pane pulses and returns `{ ok, surface }` / NOT_FOUND, a `#page` fragment focuses the Page pane on load and an unknown fragment is ignored (0.25 h)

## 5. Snapshot

- [x] 5.1 Implement `kickoff.snapshot` over the surfaces' `summary()` with bounds and `{ ready: false }`; verify `kickoff-snapshot.test.tsx` checks annotations (readOnly, untrusted), the summary shape per stub surface, the 60/100/50/40 bounds, revision after a human edit and the not-ready case (0.5 h)

## 6. Panel and confirm

- [x] 6.1 Build the catalog (`src/kickoff/lib/catalog.ts`: groups per surface and selection scope, badges, samples, withheld with reasons) and the theme; verify `catalog.test.ts` asserts every registered tool has an entry, no entry is unregistered, and the four withheld names are present (0.25 h)
- [x] 6.2 Port or reuse the confirm dialog and wire `ConfirmationHost`; verify `confirm.test.tsx`: Decline is the first control, confirm inert for 400 ms, typed reason returned, empty reason returns "declined_by_user" (0.25 h)

## 7. Budget, QA and attribution

- [x] 7.1 Add `budget.test.ts` on the `chatgpt` preset: mount = 1 change, all selection scopes enabled = at most 4 changes, descriptor bytes < 65536; verify it passes with the three core surfaces registered (0.25 h)
- [x] 7.2 Add `scripts/qa/kickoff-room.mjs` (Puppeteer `page.webmcp` on Chrome for Testing 152): lists tools, calls `kickoff.snapshot` and `kickoff.focus_pane`; verify the transcript shows the tool list and both results against `next dev` (0.25 h)
- [x] 7.3 Write the README attribution section and check the footer; verify `room.test.tsx` finds each shipped editor's name with "MIT" in the footer (0.25 h)
