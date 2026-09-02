## Context

`Room.tsx` already takes the panes it draws as a prop (`surfaces`, defaulting to `SURFACES`), every pane is a self-contained module under `src/kickoff/surfaces/*/index.ts`, and the whole room lives in one store behind `RoomStoreProvider` over one key. A room of one pane is therefore mostly a matter of what the room is handed and what it leaves out. See proposal.md for why.

The room's own two tools (`kickoff.snapshot`, `kickoff.focus_pane`) are registered by `RoomTools`, which also renders every surface's `Tools`; the panel's catalog is composed by `kickoffCatalog`, which opens with the room's own group.

## Goals / Non-Goals

**Goals:**
- One route per editor, each rendering the room it already is with one pane.
- A tab's tool set and its panel catalog are that editor's, with nothing of the room's in either.
- One nav a person crosses the room and its tabs with.
- A tab the person comes back to shows what another tab wrote.

**Non-Goals:**
- A second store, a second key or a per-surface storage shape.
- Cross-tab messaging (`BroadcastChannel`, a `storage` event listener): a tab reads when the person looks at it.
- Any change to a surface's tools, their descriptions or their confirmations.

## Decisions

**D1. `<Room surfaces={[one]} single />` rather than a second component.** The tab is the same room: the same store, the same panel, the same dialogs, the same footer, the same "Start over". A `single` flag says what the room leaves out — the grid, the pane-focus line, "Reset layout", the room's own tools — rather than a parallel component that would drift from the room. A `single` room with no surface to hold is a caller's mistake rather than a state to draw, so it throws and names what to pass. Alternative considered: a `SinglePane` component of its own; rejected because five of the room's six parts would be copied into it.

**D2. The room's tools move behind a component boundary.** Hooks cannot be skipped, so `RoomTools` splits: `SurfaceTools` renders every surface's `Tools`, and `RoomTools` registers `kickoff.snapshot` and `kickoff.focus_pane` and then renders `SurfaceTools`. The room mounts `RoomTools`; a tab mounts `SurfaceTools`. `single` never changes for a mounted page, so nothing remounts.

**D3. `kickoffCatalog(surfaces, focused, { room })`.** The catalog gains one option rather than a second function, so the panel's groups stay composed in one place. With `room: false` the `kickoff` group and its two rows are left out; the withheld list keeps `kickoff.reset`, because starting over is still what this page never gives a tool. A page holding one editor also passes `focused` as null, the way its header leaves out the focused pane: the tag says which of several panes the person is in, and there are not several.

**D4. The route pages are server pages over one client component.** `SurfaceRoom` takes a `SurfaceId` — a string, so nothing non-serializable crosses the boundary — and picks the surface out of `SURFACES` itself, memoised so the panel's catalog is not rebuilt on every render. Each `src/app/kickoff/<id>/page.tsx` is then its own `metadata` plus one line.

**D5. Freshness is a read on the way back, in the provider, against the value this tab last saw.** The provider already owns hydration and persistence, so the re-read sits beside them: when the person comes back to the page, read the key and dispatch `hydrate` when what is there is not the string this tab last read from it or wrote to it. Coming back is three events rather than one — `visibilitychange` for the tab, `focus` for the window, because two windows side by side are both visible and no visibility event fires as the person moves between them, and `pageshow` for a page the browser restored, where nothing mounts and the hydrating read never runs again — and all three are guarded by `visibilityState === "visible"`, so a hidden page still reads nothing. That string — one mark, kept by the write path and by the read path — is the test rather than the `revision`, which counts the changes made in a tab and not the writes to the key: two tabs three changes in each both stand at revision 3, so a revision test lets one tab keep a room the other has replaced, and it reads "the same revision" as "the same room" when the two rooms have nothing in common. A key holding nothing differs from the mark too, and it is the other tab's "Start over", so the page takes the empty room rather than keeping — and writing back — a launch nobody else has. What the mark still keeps out is what a re-read must never do: a tab that only lost focus reads its own value back and changes nothing, and a tab that is not visible reads nothing at all, so no room lands under a cursor the person is typing with. Alternative considered: the `storage` event, which fires in other tabs immediately; rejected because it would re-render hidden tabs and land a room under an editor the person is typing in.

**D6. Loading the sample fills all four surfaces.** The room reads the samples from `SURFACES` rather than from the panes it was handed, so a launch loaded on the Brief tab is a whole launch and the other tabs are not empty when the person switches.

**D7. The published copy moves to `/kickoff/published`.** `/kickoff/page` becomes the Page editor's tab, so the copy needs a route that is not a surface id. `published` is not a surface id and cannot become one. The pane's stamp, the page driver and the spec follow it.

**D8. `/kickoff#<surface>` keeps working.** The room's fragment focus is untouched, and `routeLabel` reads both forms as `Kickoff · <Pane>`, so `public/seed/handoff.json` — which is not regenerated here — keeps its links and its labels while new links point at the tabs.

**D9. Puck fills a single pane by rule, not by grid.** In the room the grid gives `.kk-pane-box` its height; on a tab there is no grid, so `.kk-app.is-single` gives the pane box and the pane body their height, and the page then scrolls inside the editor rather than in the document — which is what `.pg` and the `PuckLayout-inner` rule already expect of their container.

**D10. A freshened page mounts its editors again.** Every editor reads its slot out of the store once, as it mounts: Tiptap loads the document, Puck and the calendar open on the slot and hold it from there on. A page that replaces its room on `visible` therefore has to hand the editors what it read, and it does that by mounting them again — the room carries a `generation`, moved by a re-hydration and by nothing else and never stored, and a pane keys its View on it. The pane's tools stay mounted: they hold the handle the new View installs its adapter on, so `brief.get` answers with the document on screen and the next `brief.insert` writes into it. Alternative considered: a reload method on every adapter, called when the room moves; rejected because it is four editors' worth of reload paths — each with its own idea of what "the same document" is, and each having to decide what to do with a cursor — for a case where nothing is mid-edit: the page was hidden, and what it drops is a document nobody in this tab has touched since it was read.

**D11. The grid arrives as a chunk of its own.** `Room` is one component over five routes, so a static import of `RoomGrid` puts react-grid-layout and its two stylesheets in the first load of the four editors' pages, which never draw a grid. `next/dynamic` moves it behind the condition it is already rendered under, and `ssr: false` costs nothing because the room draws nothing until it has read `kickoff:v1`. Measured on the prerendered pages — the scripts each one asks for, uncompressed, this build's Turbopack printing no size column — with only the import style differing: 787.0 kB for the room and 787.3 kB for each editor's page with the static import, 720.4 kB and 720.7 kB with the dynamic one. The 66 kB the four editors' pages drop is the grid's chunk, which the room fetches when it draws the grid and an editor's page never asks for. The room and its tabs are level because the room fetches the grid after hydration rather than up front.

**D12. Two navs in the header, each with its own `aria-current="page"`.** The header carries two lists: the site's, across the products, where Kickoff is current on `/kickoff` and everything under it, and the room's, across the room and its four editors, where the page's own route is current. `aria-current` marks the current item within a set of related elements, so one mark per list is what a reader of either list expects, and both lists are labelled — "Products" and "The room and its editors" — so the two are never read as one. Alternative considered: dropping the site nav's mark on an editor's page; rejected because it would leave a person who lands on `/kickoff/plan` with no answer to which product they are in, and would make the mark depend on how deep a route is rather than on what it belongs to.

## Tools

The change registers no new tool and removes none. What each page offers:

| name | scope | reads/writes | confirms | withheld |
| --- | --- | --- | --- | --- |
| `kickoff.snapshot` | `/kickoff` only | reads the room | no | no |
| `kickoff.focus_pane` | `/kickoff` only | points at a pane | no | no |
| `brief.*` (5) | `/kickoff`, `/kickoff/brief` | reads and writes the Brief | `brief.clear` | `brief.export` |
| `brief.replace_selection` | the Brief's selection | writes the selection | no | no |
| `diagram.*` (4) | `/kickoff`, `/kickoff/diagram` | reads and writes the Diagram | `diagram.clear` | `diagram.export` |
| `page.*` (5) | `/kickoff`, `/kickoff/page` | reads and writes the Page | `page.remove_block` | `page.publish` |
| `plan.*` (6) | `/kickoff`, `/kickoff/plan` | reads and writes the Plan | `plan.delete_event` | `plan.send_invites`, `plan.clear_week` |
| — | every page | — | — | `kickoff.reset` |

## Storage

`kickoff:v1`, version 1, unchanged in key, shape and codec. The room and its four tabs are one room in one key; the only new read is the `visibilitychange` re-read of D5.

## Third-party packages

None added. The pages that change draw with the packages already vendored or installed: `@tiptap/react` 3.30.5 (MIT), `@excalidraw/excalidraw` 0.18.1 (MIT), `@measured/puck` 0.20.2 (MIT), `react-big-calendar` 1.20.0 (MIT), `react-grid-layout` 2.2.4 (MIT, the room only, in a chunk of its own), `react-model-context` (MIT, vendored), `next` 16.3.3 (MIT), `react` 19.2.8 (MIT). The QA driver runs on `puppeteer-core` 25.9.0 (Apache-2.0) against Chrome for Testing.

## Risks / Trade-offs

- [A person editing on one tab while another tab writes] → the re-read happens on `visible` only, so nothing lands under a cursor on a hidden tab; the tab the person is on keeps its own room until they leave it.
- [Two tabs both writing the debounced `kickoff:v1`] → last write wins, as it already does for two windows on `/kickoff`; the revision test keeps a stale read from replacing a newer room.
- [A link in the committed seed still uses `/kickoff#<surface>`] → both forms resolve and both are labelled; the seed is regenerated on its own schedule.
- [The Page editor sized by the grid in the room and by a rule on its tab] → the driver opens the Page tab and the room in one run, so a rule that only works in one of them fails there.
