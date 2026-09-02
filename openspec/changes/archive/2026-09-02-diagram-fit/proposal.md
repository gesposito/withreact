## Why

`diagram.add` makes the caller do two jobs a whiteboard should do for it: pick a box size and pick a position. An agent sketching an architecture writes labels of six or seven words, leaves the size out (200×90) and invents an `x` and a `y` for every shape — so the labels spill out of their boxes and the shapes collide or sit on one line. The pane knows how big a label is and where there is room; the caller does not.

## What Changes

- A shape with a label is never smaller than the label needs: the pane wraps the label at the width a box may reach, measures it at the editor's font size, scales it by the shape holding it, and grows the box to fit. The caller's `width` and `height` become minimums rather than a way to clip a label.
- `x` and `y` become optional. A shape without them is laid out by the pane in layers read off the call's own arrows — a column per rank, left to right, and rows of at most four for the shapes no arrow touches — below everything already on the canvas and below the shapes the same call placed itself. A call may mix placed and unplaced shapes.
- `diagram.add`'s description tells the caller what reads well: labels of a few words, the box grows to fit, leave `x` and `y` out unless you have a layout in mind, arrows bind by id and follow the shapes.
- A QA harness, `bun run qa:diagram`, draws a seven-shape architecture with no positions at all and checks the result on a real canvas: no two shapes overlap, every labelled box is at least its label's size, no label sits over a box that is not holding it, no arrow runs through a box that is neither of its ends, the drawing's bounds are the shapes' own union, and a screenshot of the pane is saved beside the transcript.

## Non-goals

- No layout engine beyond ranking the call's own shapes: no edge routing, no crossing minimisation, no re-flowing of what is already on the board. The person moves shapes; the pane never moves them back.
- No new tool and no new field: `diagram.get`, `diagram.fit`, `diagram.clear`, the summary and what is withheld keep their shapes. Two numbers they already carried are corrected: the box a read reports for an element the editor keeps as a run of points — an arrow running left or up was measured as if it ran right and down — and the zoom `diagram.fit` answers with, which was read before the view had finished travelling.
- No new dependency, and no measurement of real glyphs: the estimate is arithmetic on the label.

## Demo beat

An agent is asked for an architecture sketch, sends seven labelled shapes and six arrows with no coordinates, and the pane draws a readable diagram: every label inside its box, a column per step of the arrows, arrows bound to the boxes so the person can drag them apart.

## Capabilities

### New Capabilities
- none

### Modified Capabilities
- `diagram-surface`: `diagram.add` sizes a labelled shape from its label and places a shape whose position the caller left out.

## Impact

- Changed: `src/kickoff/surfaces/diagram/skeleton.ts` (sizing and placement), `src/kickoff/surfaces/diagram/adapter.ts` (the box read off an element, and `scrollTo` answering when the view has arrived), `src/kickoff/surfaces/diagram/DiagramView.tsx` (the scroll's animation awaited), `src/kickoff/surfaces/diagram/DiagramTools.tsx` (schema and description), `test/kickoff/diagram-skeleton.test.ts`, `test/kickoff/diagram-surface.test.tsx`, `test/kickoff/diagram-tools.test.tsx`, `test/kickoff/diagram-fake.tsx`, `package.json` (`qa:diagram`).
- Added: `scripts/qa/diagram.mjs`.
