## Why

`diagram-fit` gave `diagram.add` boxes that fit their labels and columns read off the call's own arrows. On the live site an architecture sketch still comes out unreadable four ways: labels clipped at both ends, arrow labels on the boxes, opposite arrows between the same two boxes on top of each other, and an arrow that skips a column straight through the boxes in between. Three are geometry the pane never worked out; the fourth is a measurement taken with the wrong font.

## What Changes

- The pane waits for the font the editor draws labels in. Excalidraw measures a bound label with whatever font is loaded at conversion time, and on a fresh tab Excalifont only arrives when the first text renders — so the first `diagram.add` was measured with a fallback and drawn with the wider real thing, which is the clipping. The canvas starts that font as soon as the editor is ready, and `diagram.add` waits for the same load, with a short timeout so a font that never arrives never holds a call.
- A column gap is as wide as what has to fit in it: at least the room the widest label of the arrows running across it needs plus 60 px, never less than the 80 px it was. The editor re-wraps a bound arrow label that is wider than the arrow leaves it, so the room a label needs is its own width up to 220 px and `width / 0.7` past that; arrow labels themselves wrap at 34 characters.
- Two arrows that connect the same pair of boxes in opposite directions attach either side of the middle of the facing edges instead of both at it — 35 % and 65 % at the least, and further apart when their labels need the room — so they run parallel and their labels sit apart.
- An arrow whose two ends are more than one column apart runs along a lane above the columns, carrying its label on that run: up out of the top of its source and down into the top of its target when both stand first in their columns, and otherwise out of the side and up the gap beside the column, so a box stacked above either end is never crossed. The lanes are 40 px apart, the shorter spans nearest the boxes, and the block opens far enough below what it has to clear for them. Its ends stay bound, so it still follows the boxes when the person drags them.

## Non-goals

- No edge routing beyond the one lane: an arrow between neighbouring columns still runs straight, and nothing already drawn is moved.
- No glyph metrics. The label estimate stays arithmetic; the font is awaited so the editor's own measurement is the right one, not so the pane can copy it.
- No new tool, no new dependency, no change to the room's stored state. `diagram.get` gains one field, `points` on an arrow or a line, so the driver can check the route the editor drew.

## Demo beat

An agent sketches how the wrapper, the registry and the browser's agent fit together — seven shapes, nine arrows, a cycle, no coordinates — and the pane draws it readably: every label inside its box with both ends visible, every arrow label in the gap it crosses or on its lane, the two question-and-answer pairs side by side, the two long arrows over the top, one of them out of a box stacked under another.

## Capabilities

### New Capabilities
- none

### Modified Capabilities
- `diagram-surface`: `diagram.add` measures a label with the font it is drawn in, and lays out arrows that clear the boxes; `diagram.get` reports the points an arrow or a line runs through.

## Impact

- Changed: `src/kickoff/surfaces/diagram/skeleton.ts` (gaps, arrow-label wrap, attachment fractions, lanes), `adapter.ts` (`points` on an arrow's or a line's row), `DiagramTools.tsx` (the font awaited before a call draws), `DiagramView.tsx` (the font started when the editor is ready), `test/kickoff/diagram-skeleton.test.ts`, `test/kickoff/diagram-tools.test.tsx`, `test/kickoff/diagram-surface.test.tsx`, `scripts/qa/diagram.mjs`, `README.md`.
- Added: `src/kickoff/surfaces/diagram/fonts.ts`, `test/kickoff/diagram-fonts.test.ts`.
