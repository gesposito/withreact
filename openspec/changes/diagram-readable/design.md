## Context

`diagram-fit` left `src/kickoff/surfaces/diagram/skeleton.ts` sizing every box from its label and laying the shapes a call leaves unplaced out in columns ranked by the call's own arrows. Drawn on the live site with an eight-arrow architecture sketch, four things still read badly. The labels are clipped at both ends although the boxes carry the computed widths. Arrow labels are wider than the 80 px between two columns, so "asks before anything destructive" lands on the boxes. The two arrows between the Registry and the Browser's agent — and between the Registry and the Person — leave and land at the same two points, so each pair is one line with two labels on it. And the arrow from the Mounted components to the Registry crosses the wrapper's whole column on its way.

The first is not geometry. Excalidraw measures a bound label with the fonts loaded at the moment `convertToExcalidrawElements` runs, and Excalifont — `DEFAULT_FONT_FAMILY` at `DEFAULT_FONT_SIZE` 20 — is only fetched when the first text renders. On a fresh tab the agent's first call is therefore measured in a fallback and drawn in the wider real face: the container keeps the width the skeleton asked for and the text inside it comes out wider than the container, which is a label clipped at both ends.

The three constraints from `diagram-fit` still hold: the skeleton module is pure and cannot measure text, the pane may not move what is already drawn, and a call has to answer inside the client's own call budget.

## Goals / Non-Goals

**Goals:**
- A label the pane sized is drawn inside the box the pane sized for it, on a tab that has never drawn one before.
- An arrow's label is readable where the arrow runs: in the gap it crosses, beside its opposite number, or above the rows.
- The rules stay arithmetic in one pure module, pinned in vitest, and looked at on a real canvas through one driver run.

**Non-Goals:**
- Edge routing. One lane above the columns for the arrows that skip one, and nothing else: no bends, no crossing minimisation, no re-flow of what is drawn.
- Measuring glyphs. The estimate stays 11 px a character; the font is awaited so the editor's own measurement is taken against the face it draws with.
- A new tool, a new field on `diagram.get`, a new dependency or a change to the room's stored state.

## Decisions

**D1. The label font is started with the canvas and awaited by the call.** `src/kickoff/surfaces/diagram/fonts.ts` holds `LABEL_FONT = "20px Excalifont"` and `loadLabelFont(timeout)`, which resolves when `document.fonts.load(LABEL_FONT)` settles or when `FONT_TIMEOUT_MS = 1500` passes, whichever is first, and resolves at once where there is no `document.fonts` at all. `DiagramView` fires it when the editor hands over its API — the earliest moment the editor has registered its own faces — and `diagram.add` awaits it before it reads the canvas and builds the call, which is before the converter runs. The module is pure and imports no editor bundle, so the tools can await it without pulling Excalidraw into their chunk.

Excalifont is the only family to load: the skeleton sets no `fontFamily`, so every label it draws takes the editor's default, and Excalidraw's own family list — Virgil, Helvetica, Cascadia, Excalifont, Nunito, Lilita One, Comic Shanns, Liberation Sans — is only reachable through the editor's own font picker, which changes an element the person owns rather than one a call is drawing. `document.fonts.load` with no text argument loads the faces covering the browser's own probe string, which is the Latin subset a label is written in; Excalifont's fallbacks (Xiaolai, Segoe UI Emoji) cover characters the estimate does not model and are left to load on demand.

The timeout is the point of the race: a font that 404s or a browser that blocks the fetch would otherwise hold every `diagram.add` for as long as the fetch takes. 1500 ms is under the ~20 s a shim allows per call and long enough for a woff2 on this origin. Alternative considered: `document.fonts.ready`, which waits for every face the page has asked for — including the editor's other seven families — and resolves before the ones nobody has asked for yet are even requested.

**D2. A column gap is as wide as its labels need, which is not the same as as wide as they are.** The gap between the columns of rank `r` and `r + 1` is `max(COLUMN_GAP, room(widest) + ARROW_LABEL_GAP)`, where `widest` is the widest wrapped label of the arrows the pane draws straight across that gap and `ARROW_LABEL_GAP = 60` is 30 px of air on each side — 10 px more than the leg an arrow over the top drops `LEG_OUT` into the gap (D5), so a leg never touches a label however wide the label is. `COLUMN_GAP = 80` stays the least a gap is, so a call whose arrows carry no labels lays out exactly as it did. Only the arrows between those two columns count: an arrow that skips a column goes over the top (D5) and its label never enters the gap, and an arrow inside one column crosses no gap at all. Both directions count, because the return half of an opposite pair (D4) crosses the same gap.

`room` is where the editor's own rule comes in. Excalidraw gives a bound arrow label `max(ARROW_LABEL_FLOOR, ARROW_LABEL_FRACTION × arrow width)` — 220 px whatever the arrow is (font size 20 times its own ratio of 11) and 70 % of the arrow's width past that — and re-wraps any label wider than that. A gap sized to the label alone is therefore too narrow for it: the pane's own line breaks are thrown away and a label meant for one line comes back as two, on top of the label of the arrow running back beside it. So `room(w)` is `w` up to 220 px and `⌈w / 0.7⌉` past it, and the 60 px of air is what makes the fit hold once the editor has pulled each end back from its shape. This was found on the canvas rather than in the source: the first run drew exactly that two-line label.

**D3. An arrow's label wraps at 34 characters.** `wrapLabel` takes the wrap width, and an arrow's label is wrapped at `ARROW_WRAP_CHARS = ⌊MAX_ARROW_LABEL_WIDTH / CHAR_WIDTH⌋ = 34` rather than the 25 a shape's label uses, with the lines joined by newlines in the label text the skeleton sends — Excalidraw draws a multi-line bound label on an arrow as it does inside a box. The cap and the wrap are the same number, the way they are for a shape: `MAX_ARROW_LABEL_WIDTH = 380` is the widest one label may be, so no label opens a gap past `⌈380 / 0.7⌉ + 60 = 603`.

34 is chosen against D4 rather than for its own sake. Two arrows of a pair are 30 % of a box's height apart, which on the shortest box the pane draws is 31.5 px, and a label of two lines stands 50 px: only a one-line label clears its opposite number. A shorter wrap — 18 characters, which is what this change first built — is narrower per line and needs a narrower gap, but it turned each of the two sentences between the Registry and the Person into three lines, and the pair's labels were drawn on top of each other on the canvas. Alternative considered: widening the pair's fractions instead, which would need `0.14 / 0.86` to clear three lines and would leave every arrow attaching at the corners of its edge.

**D4. Opposite arrows attach at 35 % and 65 %.** Two arrows of the same call whose ends are the same pair of elements in opposite directions leave and land at `EDGE_NEAR = 0.35` and `EDGE_FAR = 0.65` along their facing edges — the fraction is down a left or right edge and across a top or bottom one — the one the call lists first taking the near fraction. Both ends of one arrow take the same fraction, so the two runs are parallel rather than crossing. Every other arrow keeps the middle, so nothing else in the layout moves. A pair listed twice in the same direction is not an opposite pair and keeps the middle: the two arrows are the same run, which is what a caller that sent it twice asked for.

**D5. An arrow that skips a column runs over the top, in a lane the layout hands it.** `layOut` picks out the arrows whose two ends it ranked more than one column apart and gives each a lane: lane 0 is `LANE_MARGIN = 40` px above the top of the columns and each further lane `LANE_GAP = 40` px above the last — a line of label and 15 px of air — so two long arrows never share a line and their labels never share a height. The lanes go to the shortest spans first and, at equal span, in the order the call lists the arrows, so a short hop never has to climb over a long one. The block's own top clears them: with `n` lanes the block opens `max(FLOW_MARGIN, LANE_MARGIN + (n − 1) · LANE_GAP + LINE_HEIGHT / 2 + LANE_AIR)` below what it has to clear, rounded up to a whole pixel — 80 for one lane, whose 72.5 is under the margin the block keeps anyway, and 113 for two — with `LANE_AIR = 20` between the highest label and what stands above. On an empty canvas the block still opens at `y = 0`: the shapes start at the origin and the lanes and their labels are what reach above them, which is what a caller reading `bounds` sees.

The route depends on what stands above the arrow's ends. When both ends are the first box of their column, the arrow is four points: up out of the source's top edge, along the lane, and down into the target's top edge — at the middle of both edges, or `EDGE_NEAR` and `EDGE_FAR` across them for the two halves of an opposite pair, so the pair's legs stand apart. Otherwise a leg up from the top edge would run through the box stacked above, so the arrow is six points that keep to the gaps between the columns: out of the side of its source that faces the target, `LANE_EDGE = 0.15` of the box's height from its top, along to `LEG_OUT = 20` px past the source's column, up to the lane, across, down the gap beside the target's column to `LANE_EDGE` down the target, and in through its facing side. The leg turns past the column's edge rather than the box's, because a box narrower than its column is centred and a wider one stacked above it would otherwise be pierced; and 20 px into a gap sized by D2 leaves the leg 10 px clear of the gap's labels. Two arrows whose legs drop into the same gap share the leg's x — one trunk, up to two lanes — which reads as one bus rather than as two lines a pixel apart. The endpoints stay `start: { id }` and `end: { id }` either way, so the editor binds them and the run follows the boxes when the person drags them; the editor nudges the first and last point by half a pixel when it binds, which the geometry has room for.

The count of points is where the label goes. Excalidraw puts an arrow's bound label on the middle *point* when the count is odd and on the midpoint of the middle *segment* when it is even (`LinearElementEditor.getBoundTextElementPosition`), so the lane has to be the middle segment: segment 1→2 of four points and 2→3 of six, and neither route ever has five. Alternative considered: routing under the rows, which would collide with the block of shapes no arrow touches.

**D6. What the driver checks, and what it had to restate.** `scripts/qa/diagram.mjs` draws the eight-arrow call — a cycle, two opposite pairs and a two-column span — and keeps every check `diagram-fit` gave it, with three of them restated for the geometry this change adds:

- **New.** Every bound label's own `width` is at most the room its container leaves it: `w − 10` of a rectangle, `round(w / 2 · √2) − 10` of an ellipse, `round(w / 2) − 10` of a diamond. This is the check for D1 and the one that fails on the label the editor re-measured in a font the skeleton never saw.
- **New.** No segment of an arrow crosses a box that is neither of its ends. `diagram.get` reports the box an arrow's points cover rather than the points, so the driver rebuilds the run: an arrow whose box reaches above both its ends is one of D5's, and its four points are the two top-edge middles and the top of its box; every other arrow is the two-point diagonal `diagram-fit` already read. Each segment is then clipped against every other box by Liang-Barsky, as before.
- **Restated.** "Every arrow leaves one column and lands in the next" becomes "no arrow's two ends share a column": the return half of an opposite pair runs right to left, which the old wording counted as a failure.
- **Restated.** "The drawing's bounds are the shapes' own union" keeps three sides — left, right and bottom are the shapes' own — and allows the top to reach above the shapes by at most the lanes and the height of a label on one.

## Tools

No tool is added or withdrawn, and no input schema changes; `diagram.add` waits for a font before it draws.

| name | scope | reads/writes | confirms | withheld |
| --- | --- | --- | --- | --- |
| diagram.get | room | reads the canvas | no | no |
| diagram.add | room | writes shapes and arrows | no | no |
| diagram.fit | room | writes the view only | no | no |
| diagram.clear | room | removes every element | yes | no |
| diagram.export | — | — | — | yes ("sharing a drawing stays human") |

## Storage

Unchanged: the room is one key, `kickoff:v1`, version `1`, and the pane's slot inside it stays `surfaces.diagram.elements`. Points, sizes and positions live in the elements, so a drawing stored before this change opens exactly as it was.

## Third-party packages

None added. The pane draws with `@excalidraw/excalidraw` 0.18.1 (MIT), whose `FONT_FAMILY` list and `DEFAULT_FONT_FAMILY` this change reads; the driver runs on `puppeteer-core` 25.9.0 (Apache-2.0) and `@puppeteer/browsers` 3.2.1 (Apache-2.0), both already dev dependencies.

## Risks / Trade-offs

- [A tab that already drew a label loads the font once and every later call awaits a promise that is already settled] → `document.fonts.load` on a loaded face resolves in a microtask, so the wait costs nothing after the first call; the timeout only ever fires when the fetch genuinely does not finish.
- [The font could be blocked, and then every call pays 1500 ms] → the pane starts the load with the canvas, so the wait has already been spent by the time the first call arrives; a blocked font also means a fallback face, which is the drawing this change cannot fix.
- [A sentence on an arrow opens a gap of 500 px or more, and a wide drawing makes small boxes in a pane of four] → `MAX_ARROW_LABEL_WIDTH` caps what one label may ask for, `diagram.fit` and the person's own zoom answer the rest, and the gap constants sit in one block in `skeleton.ts`. The eight-arrow sketch comes out 2,638 px wide and reads at the 40 % the pane zooms it to.
- [A label of more than one line on an opposite pair is still taller than the 30 % of a box's height between the two runs] → the wrap keeps a label of up to 34 characters on one line, which covers the sentences an agent writes; a longer one wraps, and the pair's runs are still apart and clear of the boxes, which is what the driver checks.
- [A lane above the columns puts the drawing's top above `y = 0`, which a caller reading `bounds` after a call sees] → `diagram.get` reports the box the points cover, so the number is right rather than surprising, and `diagram.fit` frames it.
- [The editor re-normalises a bound arrow, so the four points are a starting geometry rather than the last word] → the driver reads the points back off the canvas rather than trusting the skeleton, and the crossing check runs on what the editor actually drew.
