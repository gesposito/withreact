## Context

See proposal.md - Why. Constraints that shape the approach: no server and no paid service (Vercel Hobby, everything client or static); four heavy editors (Tiptap ~660 KB, Excalidraw ~1.4 MB plus fonts, Puck ~600 KB, react-big-calendar ~590 KB) that must not render on the server; the ChatGPT shim's 10 tool-set changes per turn, sticky scopes and 64 KB of descriptors; the headline beat needs the agent writing in one pane while the person types in another; the site shell mounts one `<AgentPanel>` per product with a product-provided catalog and theme; tests run in jsdom with the `model-context` testing fake, where none of the editors can mount.

## Goals / Non-Goals

**Goals:**
- One room, one registry, one mount-time tool-set change, one snapshot.
- Surfaces are interchangeable modules behind one contract, testable without their editors.
- The person's editor gestures are never captured by the room's own drag layer.

**Non-Goals:**
- Cross-tab or cross-device state.
- A general pane framework; the contract serves these four panes.
- Server rendering of any editor.

## Decisions

### D1. Eager Tools, lazy View, adapter in between
Each surface exports `tools: FC<{ handle }>`, `View: lazy client-only component`, `summary`, `catalog`, `initial`. `Tools` mounts with the room and registers every tool immediately; its executes talk to a `SurfaceAdapter` that the View installs into a `handle` ref once the editor is ready (`handle.ready(adapter)`). Before that, mutations answer `NOT_READY` and reads answer `{ ready: false }`. Why: the alternative (register inside the View) makes each lazy chunk a separate tool-set change - up to four changes at load on the shim - and makes the tools untestable without the editor. The adapter is the seam the tests fake: `getState`, `apply`, `select`, `highlight`, `summary`.

### D2. Selection scopes, not focus gating
Focus (last pointer down or focusin per pane) drives the header label, the panel tag and `snapshot.focused` only. Tools are gated by *selection* scopes (`brief.selection`, later `page.selection`/`diagram.selection` if a surface adds one) enabled while that editor holds a selection, sticky on the shim. Why: gating a surface's core tools on focus would unregister `diagram.*` the moment the person clicks back into the brief, which is exactly when the agent is drawing; selection is the state that is meaningfully "in the person's hand". This is a deliberate narrowing of "scopes follow the focused pane": what follows the person is the selection scope, the core set stays.

### D3. Room store: one external store, one key
A reducer-backed external store (`useSyncExternalStore`, as in the prototype) holds `{ version: 1, launch, layout, focused, surfaces: Record<SurfaceId, unknown>, edits: EditRecord[], revision }`. Surfaces own the shape of their slot (`surfaces.brief`, ...) and serialise on every editor change (debounced 300 ms); the room writes `kickoff:v1` debounced 500 ms. Alternative: one key per surface - rejected, one snapshot and one "start over" are simpler with one document.

### D4. react-grid-layout with a header handle
`react-grid-layout` 2.2.4 (`WidthProvider(Responsive)`), `draggableHandle=".pane-header"`, `resizeHandles=["se"]`, `cols` 12 at >=1200px and 1 (stacked) below; rows 30 px; default 2x2 for four surfaces, 2x1 + 1 wide for three. Fallback if the drag layer interferes with an editor in QA: a fixed CSS grid with the same pane order behind a `KICKOFF_GRID=fixed` build flag. Why grid-layout over dnd-kit: resizing and persistence come for free; the handle option keeps editor bodies untouched.

### D5. Panel placement
The panel is the product's own docked column at >=1200px (`layout.top` = header height) and the bottom sheet below; the room reserves the column so Puck's field sidebar and Excalidraw's toolbar stay visible. `showActivity` on: the room has no separate activity drawer.

### D6. `as` and edit records
A shared `asSchema` (1-60 chars) is spread into every mutating tool's input schema; a shared `recordEdit(ctx, surface, as, summary, ids)` helper commits, calls `ctx.touched(ids)`, appends the edit record with `by: as ?? agentName` and bumps `revision`. Surfaces that can, also stamp the author on the artifact (Excalidraw `customData.by`, Puck block `props.by`, plan event `by`).

### D7. Confirm dialog
Port the prototype's confirm dialog (decline-first, 400 ms arming, reason field) unless the site shell already exports one; the room wires it through `ConfirmationHost`. Only tools that destroy content confirm: `brief.clear`, `diagram.clear`, `page.remove_block`, `plan.delete_event`.

### D8. Tests and proof
vitest + jsdom + testing fake presets `chrome152` and `chatgpt`; surfaces are exercised through fake adapters; the real editors are proven by the Puppeteer `page.webmcp` driver against `next dev` (Chrome for Testing 152/153) in `scripts/qa/kickoff-*.mjs`.

## Tools (room level)

| name | scope | reads/writes | confirms | withheld |
|---|---|---|---|---|
| kickoff.snapshot | always | reads all surfaces (untrusted) | no | - |
| kickoff.focus_pane | always | writes viewport only | no | - |
| kickoff.reset | - | - | - | yes, "starting over stays human" |

Surface tools are tabled in each surface change's design.md.

## Storage

Key `kickoff:v1`; value `{ version: 1, launch: { name, createdAt }, layout: { lg: Layout[], sm: Layout[] }, focused: SurfaceId | null, surfaces: { brief?, diagram?, page?, plan? }, edits: { at, surface, by, summary }[], revision: number }`. Edits capped at 200 entries.

## Third-party packages

| package | version | license |
|---|---|---|
| react-grid-layout | 2.2.4 | MIT |
| react-model-context, model-context | vendored | MIT |
| (editors) | see surface designs | MIT |

## Risks / Trade-offs

- [Drag layer steals pointer events from an editor] → header-only handle; fixed-grid fallback flag.
- [Four editor chunks on one page] → lazy Views, Brief first, others after first paint; skeletons keep layout stable.
- [Descriptor bytes creep past 64 KB as descriptions grow] → a unit test asserts total bytes on the `chatgpt` preset.
- [Puck's own sidebars and the panel compete for width] → Puck renders inline (`iframe.enabled: false`) with the left sidebar collapsed by default; panel column reserved.
- [Snapshot cost on every call with large scenes] → summaries are bounded and computed from the adapter, not re-serialised documents.

## Open Questions

- Resolved: `site-shell` ports `ConfirmDialog` (its task 3.2) and sets up vitest + jsdom (its task 1.1); the room reuses both, so tasks 1.2 and 6.2 are wiring only.

## Deviations

Recorded 2026-08-29, while implementing this change. Each note says what the
plan above asked for, what was built instead, and why.

- **react-grid-layout's API (D4).** 2.2.4 replaced `WidthProvider(Responsive)`,
  `draggableHandle` and `resizeHandles` with the `useContainerWidth` hook and
  the `dragConfig` / `resizeConfig` objects. `RoomGrid` uses the current names
  (`dragConfig={{ handle: ".pane-header" }}`, `resizeConfig={{ handles: ["se"] }}`);
  the behaviour is the one D4 describes, and `room-layout.test.tsx` drives a
  real drag to prove the header is the only handle.
- **The focused group's tag.** `PanelCatalogGroup` carries a key, a title and a
  hint, and no tag, so the focused pane's group is titled `brief · focused`
  rather than tagged. The panel shows the same thing; nothing else can.
- **`recordEdit`'s parameters (D6).** It takes the room's store, the tool's
  context and the pane's handle (`recordEdit(store, ctx, handle, { by, summary, ids })`):
  the helper needs the store to append the record and the handle to read the
  slot the editor now holds and to mark the elements it changed. The `as` a call
  gave becomes `by` through `callerName(agent, as)`.
- **Selection scopes carry no name prefix (D2).** `<SurfaceSelectionScope>`
  enables and disables its tools without prefixing them, so a surface writes
  every tool under its own name (`brief.replace_selection`) in the scope or out
  of it. On a sticky client the scope stays on after its first enable and the
  tools answer `NO_SELECTION`, which is what the spec asks for; a scope that
  only went sticky would answer `SCOPE_INACTIVE` instead.
- **The highlight duration is a surface's to keep.** The contract requires the
  touched elements to stay marked for at least 1.5 seconds; the room carries the
  number as `HIGHLIGHT_MS` in `lib/surface.tsx` and `recordEdit` hands the ids to
  the pane's adapter, but how long a mark stays is the editor's own business.
  Nothing asserts a duration until a real View does the marking, so each surface
  change proves it for its own editor.
- **Tests live under `test/kickoff/`.** The tasks name files such as
  `src/kickoff/room.test.tsx`; this repository keeps every test under `test/`
  (vitest's `include` covers `test/**` only), so the files carry the names the
  tasks give under `test/kickoff/`. For the same reason the room's model
  (state, reducer, codec, sample launch) sits in `lib/room.ts` beside
  `lib/store.tsx`, as the tracker's model sits beside its store.
- **The surface registry ships empty.** `src/kickoff/surfaces/index.ts` exports
  no surface: Brief, Diagram, Page and Plan arrive with their own changes. The
  room-level scenarios that name those panes are proved against stub surfaces
  that implement the contract (`test/kickoff/stubs.tsx`) — one mount change,
  NOT_READY before an editor is ready, the snapshot's shape and bounds, the
  catalog and the withheld list. The footer and the README name the editors the
  build actually ships, so both grow as the surfaces land. On the built
  `/kickoff` this is visible: the panel's withheld list names `kickoff.reset`
  alone, not `page.publish`, `diagram.export` or `plan.send_invites`; the
  footer names react-grid-layout and react-model-context alone; and
  `kickoff.snapshot` answers `surfaces: {}`. Each list fills in as its surface
  lands, so this change is not the one that proves those requirements on the
  built site.
