## Context

`src/kickoff/surfaces/diagram/skeleton.ts` turns one `diagram.add` call into Excalidraw element skeletons: it names the elements, gives a shape the caller's `width`/`height` or 200×90, binds arrows by id and carries the canvas elements an arrow needs. It never looks at the label beyond binding it, and it takes `x` and `y` as required. `DiagramTools.tsx` holds the JSON Schema and the description the caller reads. See proposal.md — Why for the two jobs this leaves to the caller.

Two constraints shape the approach. The skeleton module is pure and has no canvas behind it (the unit tests drive it with no editor at all), so it cannot measure text: whatever it knows about a label's size, it works out by arithmetic. And the pane may not move what is already drawn — the person's shapes stay where the person left them — so a layout can only use space nothing occupies.

## Goals / Non-Goals

**Goals:**
- A label of six or seven words fits inside its box without the caller thinking about it.
- A call with no coordinates at all draws a readable diagram.
- The rules are arithmetic in one pure module, provable in vitest, and visible on a real canvas through one driver run.

**Non-Goals:**
- Edge routing, crossing minimisation, or re-flowing what is already drawn. The layout reads the call's own arrows to rank its shapes, and nothing else: it never moves a shape the caller placed or a shape already on the board.
- Glyph metrics. The estimate is deliberately coarse and deliberately generous.
- A new tool, a new stored field, or a change to the room's state.

## Decisions

**D1. The label's size is arithmetic, it is an over-estimate, and it is scaled by the shape.** `labelBox(label, type)` wraps the label at `WRAP_CHARS` characters on word boundaries (a word longer than a line is broken, as the editor breaks it), then measures the wrapped lines at `CHAR_WIDTH = 11` px per character and `LINE_HEIGHT = 25` px per line — font size 20, the editor's default — and adds `LABEL_PADDING = 40` px on each side. Excalidraw's own bound-text padding is 5 px; 40 is chosen so the estimate stays above the real text at any glyph width the editor's fonts produce, which is the direction that matters: a box too roomy reads as a diagram, a box too tight reads as a bug.

That much is a rectangle's box. The editor gives bound text `w - 10` of a rectangle's width but only `round(w / 2 * √2) - 10` of an ellipse's and `round(w / 2) - 10` of a diamond's, so `SHAPE_SCALE` widens the box by the reciprocal — `1`, `√2`, `2` — and the words fit inside the shape rather than inside its bounding box. Only the width is scaled: the editor grows a container's height when its own measurement needs more, and never widens one, so a box too narrow is the one failure that reaches the person. Alternative considered: measuring with a canvas 2D context, which would be exact and would put the browser inside a module the unit tests run without one.

**D2. The caller's size is a minimum, and the wrap is the cap.** `width = max(caller's width ?? 200, labelWidth)` and `height = max(caller's height ?? 90, labelHeight)`. A label alone may push a rectangle to `MAX_LABEL_WIDTH = 360` and no further, and the way it is held there is the wrap itself: `WRAP_CHARS = floor((360 − 80) / 11) = 25`, so a line the wrap leaves is 275 px of text and 80 px of padding at the most, and the words that no longer fit become lines of their own. Deriving the wrap from the cap is what makes the two agree; wrapping at 26 and capping at 25 — what this change first built — measured a box at 366 px, found it past the cap and wrapped the same label a second time. The cap is in a rectangle's terms, so it scales with the shape: an ellipse may reach `ceil(355 · √2) = 503` and a diamond `710`, which is the same label at the same width of text. A caller that asks for 500 gets 500 — the cap bounds what a label may do, not what a caller may ask for. Alternative considered: capping the final width, which would silently shrink a box a caller sized on purpose.

**D3. A `text` shape keeps the editor's measurement.** A text element carries its own words and no box, so the skeleton sends no `width`/`height` for it — a caller's own `width` and `height` are accepted and dropped, and the schema's descriptions say so rather than the schema refusing them, because a caller that sends a size for text has made a harmless mistake and a refusal would draw nothing at all. It still needs a slot in the flow, so the layout reserves `longest line × 11` by `lines × 25` for it — a text element does not wrap, so its slot is measured unwrapped and comes out wider than the element, which keeps its neighbour clear.

**D4. Positions are optional together.** A shape is placed by the caller when it carries both `x` and `y`; carrying one of the two is not half a position, so such a shape is laid out by the pane. Mixing a caller's `x` with a laid-out `y` would put a shape somewhere neither of them chose. The `x` and `y` descriptions say this, so a caller that sends one of the two reads why its shape moved.

**D5. The layout is layered: a column per rank, read off the call's own arrows.** A shape no arrow enters is rank 0; every other shape sits one rank past the furthest shape that reaches it — the longest path, so a shape waits for every arrow into it rather than for the first — and an arrow that would close a cycle is dropped where it is met, so the ranks always settle. Each rank is a column, left to right, `COLUMN_GAP = 80` px apart and as wide as its widest box; a column's shapes stack top to bottom in the order the call lists them, `STACK_GAP = 40` px apart, and a box narrower than its column is centred across it. The shapes no arrow of the call touches have no rank, so they go in rows of `FLOW_COLUMNS = 4`, `FLOW_GAP = 60` px apart, below the columns. Only the arrows running between two shapes the pane is placing are read: one to a shape the caller placed itself, or to an element already on the board, says nothing about where the columns go. Alternative considered: a grid of four to a row in call order, which was what this change first built; it put every shape of a chain on one line, so every arrow ran through the boxes between its ends. Centring rather than aligning a narrow box in its column is what keeps an arrow crossing a gap clear of the boxes stacked above and below the one it leaves.

**D6. The block starts below everything, the same call's placed shapes included.** The first column's `y` is 80 px below the bottom of the union of the boxes already on the canvas and of the boxes this call places itself, or `0` when there are neither, and the block opens at `x = 0`. `FLOW_MARGIN = 80` is wider than the gaps inside the block so a new call reads as a new block rather than as another row of the last one. This is why the tools pass `boxesOf(diagram)` — the boxes an arrow may bind to — into `buildSkeleton` for the layout as well as for the bindings.

**D7. The description carries the direction.** The caller learns the rules from the descriptor: a few words per label, the box grows to fit, leave `x` and `y` out unless a layout is wanted, arrows bind by id and follow the shapes. It stays under the 500 characters `DESCRIPTOR_LIMITS.descriptionWarnChars` warns above, which `test/kickoff/budget.test.ts` holds every tool to.

**D8. An arrow leaves the edge that faces its target.** The skeleton starts an arrow at the middle of the edge of its source that faces the target and ends it at the middle of the edge facing back, the larger of the two gaps between the boxes' centres choosing between the sideways pair and the up-and-down one. Always leaving right and landing left — what this change first built — drew an arrow back across its own box whenever the target sat to the left or below, which is exactly what a layered layout produces for a shape stacked under another. The editor re-normalises a bound arrow, so this is the geometry it starts from rather than the last word on it.

**D9. A linear element is measured from its points.** `boxOf` in `adapter.ts` reads a shape's box off its `x`/`y` and its `width`/`height`, but an arrow's `x`/`y` is its first point and its `width`/`height` are absolute extents, so an arrow whose points run left or up covers the room behind its own origin. Its box runs `x + min(points.x) … x + max(points.x)` and the same downwards, and `describeScene` and `boundsOf` share it, so what `diagram.get` reports and what the summary's `bounds` says agree with what is on the canvas. The skeleton's own arrow box is left as it is: the editor re-normalises a bound arrow the moment it lands.

**D10. One driver, one picture.** `scripts/qa/diagram.mjs` (`bun run qa:diagram`, deliberately not in `qa:all`, which runs on every build) opens `/kickoff` on a fresh profile, empties the board, sends the seven-shape architecture with no coordinates, reads `diagram.get` back and checks what the pane promises, then saves a screenshot of the pane beside the transcript. Five of the checks are about the drawing rather than about the call: no two shapes' boxes overlap; every labelled box is at least its label's estimated size; no bound label — a shape's or an arrow's — sits over a box that is not the one holding it; no arrow's straight run from its first point to its last crosses a box that is neither of its ends, by Liang-Barsky against each box pulled in a pixel so a graze is not a crossing; and the drawing's own `bounds` are the union of the shapes' boxes within 2 px, which is how a stray arrow or label shows up as a number. The arrow's run is read off its reported box and its two ends — `diagram.get` gives the box its points cover, and a two-point arrow lies along one of that box's diagonals. The estimate is restated in the driver, which is plain Node and cannot import the TypeScript module; the driver names the module it mirrors, so the two move together.

**D11. `diagram.fit` answers after the travel, not before it.** The pane scrolls with `scrollToContent(..., { animate: true, duration: SCROLL_MS })`, which returns the moment the travel starts and calls nothing back at the end of it, so a `zoom()` read straight after is the zoom the view was already at. `scrollTo` answers a promise that resolves after `SCROLL_MS`, and `diagram.fit` awaits it before reading the zoom. `diagram.add` scrolls too but reads nothing off the view, so it lets that promise run on rather than holding its answer for it. Alternative considered: an editor callback for the end of the animation, which `scrollToContent` does not offer.

## Tools

No tool is added or withdrawn; `diagram.add` changes its input schema and its description.

| name | scope | reads/writes | confirms | withheld |
| --- | --- | --- | --- | --- |
| diagram.get | room | reads the canvas | no | no |
| diagram.add | room | writes shapes and arrows | no | no |
| diagram.fit | room | writes the view only | no | no |
| diagram.clear | room | removes every element | yes | no |
| diagram.export | — | — | — | yes ("sharing a drawing stays human") |

## Storage

Unchanged: the room is one key, `kickoff:v1`, version `1`, and the pane's slot inside it stays `surfaces.diagram.elements`. Sizes and positions live in the elements, so a drawing stored before this change opens exactly as it was.

## Third-party packages

None added. The pane draws with `@excalidraw/excalidraw` 0.18.1 (MIT); the driver runs on `puppeteer-core` 25.9.0 (Apache-2.0) and `@puppeteer/browsers` 3.2.1 (Apache-2.0), both already dev dependencies.

## Risks / Trade-offs

- [The estimate is coarse: a label of wide glyphs could still be wider than 11 px per character] → the padding is 40 px a side and the driver's screenshot is looked at before the change is called done; the four constants are in one block in `skeleton.ts` and are the only thing to move.
- [The editor grows a container's height when its own measurement needs more than the skeleton asked for, which could eat into the 60 px row gap] → the estimate is above the editor's own measurement, so it grows nothing; the driver's overlap check is what proves it on a real canvas.
- [A long chain makes a wide drawing, and a wide drawing makes small boxes in a pane of four] → `diagram.fit` and the person's own zoom answer it; the four gaps are four constants in one block.
- [A column stacked in call order can still put an arrow across a box of the column it leaves] → a box narrower than its column is centred rather than aligned, which halves the room an arrow has to cross before it clears the column, and the QA driver checks every arrow's straight segment against every box that is not one of its ends.
- [A caller that already sends coordinates sees no change and keeps drawing 200×90 boxes] → the description leads with the label and with leaving positions out, and a placed shape still grows to its label.
