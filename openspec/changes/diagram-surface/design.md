## Context

See proposal.md. The prototype proved the four tools on @excalidraw/excalidraw 0.18.1 with a 1.4 MB chunk plus fonts; the room's contract (kickoff-room design D1) puts the tools behind an adapter installed once the canvas reports its imperative API.

## Goals / Non-Goals

**Goals:** the prototype's behaviour inside the contract; fonts and CSS from this origin; author stamps on agent-drawn elements.

**Non-Goals:** element-level edit tools, export tool, library or image support, a second route.

## Decisions

- **Adapter over `ExcalidrawImperativeAPI`.** `DiagramAdapter` exposes `elements()` (non-deleted), `add(skeletons, carriedIds)` (runs `convertToExcalidrawElements` with `regenerateIds: false`, carrying referenced existing elements through the converter so arrow bindings resolve, then `updateScene` with `captureUpdate: IMMEDIATELY`), `scrollTo(ids | all)`, `clear()`, `zoom()`, `onChange(cb)`. Tools depend on the adapter; tests use an in-memory adapter with a pure `buildSkeleton` that is unit-tested on its own (id resolution, defaults, missing endpoints).
- **Author stamp.** Agent-added elements get `customData: { by }`; `diagram.get` surfaces it as `by`. Highlight uses a transient `selectedElementIds` pulse plus the pane's mark strip, not element mutation.
- **Assets.** `scripts/sync-excalidraw-assets.ts` copies `node_modules/@excalidraw/excalidraw/dist/prod/fonts` to `public/excalidraw/fonts` in `prebuild` and `predev`; `window.EXCALIDRAW_ASSET_PATH = "/excalidraw/"` set in the View module before the component mounts; `@excalidraw/excalidraw/index.css` imported in the View. `public/excalidraw/` is git-ignored.
- **Persistence.** `onChange` debounced 300 ms writes non-deleted elements to `surfaces.diagram.elements`; restore via `initialData.elements`. App state is not persisted beyond `viewBackgroundColor`.
- **UI options.** `UIOptions.canvasActions` keep export and save-to-disk for the person; the library and image tools are off to keep the pane lean; `zenModeEnabled: false`.
- **Lazy view.** `next/dynamic(() => import("./DiagramView"), { ssr: false })`, loaded after Brief.

## Tools

| name | scope | reads/writes | confirms | withheld |
|---|---|---|---|---|
| diagram.get | always | reads (untrusted) | no | - |
| diagram.add | always | writes | no | - |
| diagram.fit | always | writes viewport only | no | - |
| diagram.clear | always | writes, destructive | yes | - |
| diagram.export | - | - | - | yes, "sharing a drawing stays human" |

## Storage

`kickoff:v1` → `surfaces.diagram = { elements: ExcalidrawElement[] }` (non-deleted only).

## Third-party packages

| package | version | license |
|---|---|---|
| @excalidraw/excalidraw | 0.18.1 | MIT |

## Risks / Trade-offs

- [Fonts blocked or fetched from a CDN] → asset path set before mount; QA driver asserts no third-party font request.
- [1.4 MB chunk on a page with three other editors] → lazy, loaded after Brief; skeleton keeps the pane's size.
- [Excalidraw captures pointer events the grid wants] → drag only from the pane header (room D4).
- [Chrome 153 vs 152 differences in `consequentialHint`] → hint is carried regardless; clients ignore unknown members.
