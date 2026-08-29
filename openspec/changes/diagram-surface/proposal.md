## Why

"Sketch the architecture from the brief" is the ten seconds a judge remembers: labelled boxes and bound arrows appearing on a real whiteboard. The Diagram surface gives the Kickoff room that pane on Excalidraw, kept to one pane of four and to the four tools the prototype proved.

## What Changes

- The Diagram surface for the Kickoff room, conforming to `kickoff-surface-contract`: an Excalidraw 0.18 canvas rendered client-only, fonts served from this origin, elements stored in `surfaces.diagram`.
- Tools: `diagram.get` (read), `diagram.add` (shapes with labels and arrows bound by id, up to 60 each per call), `diagram.fit` (viewport only), `diagram.clear` (asks).
- Withheld: `diagram.export` - sharing a drawing stays human, through Excalidraw's own menu.
- Author stamping: elements added by an agent carry the actor in their custom data and glow when touched.
- Summary for `kickoff.snapshot`: count, bounds, labels.

## Capabilities

### New Capabilities
- `diagram-surface`: the Diagram pane, its four tools, its assets, its summary and its persistence.

### Modified Capabilities
- none

## Impact

- New dependency: @excalidraw/excalidraw 0.18.1 (MIT).
- Build step copies Excalidraw's fonts into `public/excalidraw/fonts` before `next build`.
- Adds `surfaces.diagram` to `kickoff:v1`.
- Depends on `kickoff-room`.

## Non-goals

- No text-to-diagram, no per-element delete or move tools, no export tool, no library shapes.
- Never the headline or a separate route; never titled "Excalidraw × WebMCP".

## Demo beat

The diagram pane is empty. The agent reads the brief, then one `diagram.add` call lands Browser → Agent → Page → Plan as four labelled boxes with three labelled arrows; the view scrolls to fit; the person drags a box and the next `diagram.get` reports the new position.
