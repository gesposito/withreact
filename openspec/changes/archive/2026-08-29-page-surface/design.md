## Context

See proposal.md. The prototype proved the five tools with `useGetPuck` inside `<Puck>`; in the room the tools must register before Puck mounts (kickoff-room D1), so the Puck-side part becomes an adapter installed from inside the editor tree.

## Goals / Non-Goals

**Goals:** the prototype's tools inside the contract; an inline editor that fits a pane beside the panel; a publish that is visibly human.

**Non-Goals:** move/replace-all/selection tools, undo tools, image blocks, hosting.

## Decisions

- **Adapter installed from a Puck override.** `PageView` renders `<Puck config data onChange onPublish iframe={{ enabled: false }} overrides={{ headerActions }}>`; a tiny `AdapterInstaller` component inside `headerActions` calls `useGetPuck()` and installs `PageAdapter` (`data()`, `setData(fn)`, `select(index)`, `find(id)`) into the surface handle. Tools live outside Puck and only see the adapter; tests use an in-memory adapter over a `Data` object. Why: `useGetPuck` needs the Puck context, tools must not.
- **Inline rendering.** `iframe.enabled: false` so the preview is part of the pane's DOM: no iframe CSP, no cross-frame highlight, the room's fonts apply. Left sidebar collapsed by default (`ui.leftSideBarVisible: false`), right sidebar shows fields for the selected block; the pane's minimum size is half the room's width.
- **Ids.** `${type}-${n}` with `n` from a counter persisted in `surfaces.page.seq` so ids survive reloads and never collide.
- **Author stamp.** Agent-inserted blocks get `props.by`; the block renderers show a small chip when `by` is set; highlight uses a `data-touched` attribute on the block wrapper via Puck's `DropZone` render wrapper for 1.5 s.
- **Publish.** `onPublish(data)` writes `surfaces.page.published = { at, data }`; `/kickoff/page` is a static route whose client component reads `kickoff:v1` and renders `<Render config data />`. The Publish button is Puck's own header button, relabelled through `overrides.headerActions` with the lock note.
- **Block config.** Hero, Heading, Text as in the prototype; Features (`array` field of `{ title, text }`), Pricing (`array` of `{ name, price, note }`), CTA (`label`, `href`, `note`), plain CSS module styles.
- **Lazy view.** `next/dynamic(() => import("./PageView"), { ssr: false })`; `@measured/puck/puck.css` imported in the View.

## Tools

| name | scope | reads/writes | confirms | withheld |
|---|---|---|---|---|
| page.get | always | reads (untrusted) | no | - |
| page.insert_block | always | writes | no | - |
| page.update_block | always | writes | no | - |
| page.focus_block | always | writes selection only | no | - |
| page.remove_block | always | writes, destructive | yes | - |
| page.publish | - | - | - | yes, "publishing stays human" |

## Storage

`kickoff:v1` → `surfaces.page = { data: PuckData, seq: number, published: { at, data } | null }`.

## Third-party packages

| package | version | license |
|---|---|---|
| @measured/puck | 0.20.2 | MIT (the tarball ships no LICENSE file; copy the upstream text into the README attribution) |

## Risks / Trade-offs

- [Puck's field sidebar and the panel compete for width] → inline rendering, collapsed left sidebar, reserved panel column (room D5).
- [`setUi` selection stale after an insert] → `focus_block` resolves the index at call time from the adapter, as the prototype's fix did.
- [Overrides tree remount churning registrations] → tools are outside Puck; only the adapter is reinstalled, which is not a tool-set change (asserted in tests).
- [`/kickoff/page` on a fresh tab shows nothing] → explicit "Nothing published yet" state.

## Deviations

- **2026-08-29 (task 2.1) — the adapter's `select` takes ids, not an index.** The
  room's `SurfaceAdapter` already has an optional `select(ids)`, and an adapter
  extending it cannot narrow that to `select(index)`. `PageAdapter.select(ids)`
  therefore takes the block's id and resolves its index inside the adapter, at
  the moment of the call — which is what the design's risk note asks for, at one
  seam instead of two.
- **2026-08-29 (task 2.1) — the touched mark rides on the block's own wrapper.**
  Puck 0.20 offers no render wrapper on `DropZone` for the items inside it, so
  the `data-touched` attribute is set by the wrapper each block's own renderer
  draws, from a mark store the pane provides through React context. The published
  route provides none, so a published block never carries the mark.
- **2026-08-29 (task 4.1) — the pane overrides `header` as well as `headerActions`.**
  The editor draws its header as a `<header>` element, which is a banner
  landmark; the room's own header is the page's one banner, and inside a pane
  this is a title bar. `overrides.header` passes the editor's header through
  with its landmark role taken off and everything in it left as it is.
- **2026-08-29 (task 3.1) — the Publish button is the pane's, not the editor's.**
  Puck 0.20 draws its header Publish as a `<span>` with no `type`, which no
  keyboard reaches and no assistive technology announces as a control. The one
  action on this page that stays the person's may not be that, so
  `overrides.headerActions` renders the pane's own `<button>` in its place. It
  publishes the page the editor holds at the moment of the press — what the
  editor's own control does — through the same `onPublish` handler.
- **2026-08-29 (review) — a caller's props are kept to the ones its type names.**
  `page.insert_block` and `page.update_block` take only the names in the type's
  own prop list; anything else in `props` is dropped rather than stored. These
  tools only ever merge, so a name no type carries would sit in `surfaces.page`
  and in the published copy, be read back by `page.get` as one of the block's
  props, and have no tool able to take it out again.
