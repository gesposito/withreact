## MODIFIED Requirements

### Requirement: diagram.add draws shapes and bound arrows in one call
`diagram.add` SHALL take `{ shapes?: [{ id?, type: rectangle|ellipse|diamond|text, x?, y?, width?, height?, label?, backgroundColor?, strokeColor? }] (max 60), arrows?: [{ from, to, label? }] (max 60), as? }`, carry `readOnlyHint: false`, create the shapes (transparent fill, #1e1e1e stroke) with their labels bound inside, create arrows bound to shapes from this call or existing ids, scroll the view to the new elements, stamp `by`, record the edit, highlight the new ids and return `{ ok: true, added: [{ id, type }], count }`. An empty call SHALL return `EMPTY`; an unknown arrow endpoint SHALL return `{ ok: false, error: { code: "UNKNOWN_ID" } }` and draw nothing.

A labelled shape SHALL be at least as large as its label needs. The label SHALL be wrapped at about 26 characters per line and measured at the editor's font size 20 — about 11 px per character and 25 px per line — with 40 px of padding on each side. The shape's width SHALL be the larger of the caller's `width` (200 when it is left out) and that measured width, capped at 360 with the wrap recomputed at the cap; its height SHALL be the larger of the caller's `height` (90 when it is left out) and the measured height. The caller's `width` and `height` are minimums and SHALL NOT clip a label. A `text` shape SHALL keep the size the editor measures for its own words.

`x` and `y` SHALL be optional and are given together. A shape carrying both SHALL be drawn where the caller put it. A shape carrying neither SHALL be placed by the pane on a flow grid: rows of at most four shapes, 60 px between shapes and between rows, filled left to right in call order from `x = 0`, the first row starting 80 px below the bottom of every element already on the canvas — at `y = 0` on an empty canvas — and below the shapes the same call placed itself, so an unplaced shape never overlaps a placed one.

`diagram.add`'s description SHALL tell the caller that labels of a few words read best, that the box grows to fit its label, that leaving `x` and `y` out lets the pane lay the shapes out, and that arrows bind by id and follow the shapes; it SHALL stay under the 500 characters the client warns above.

#### Scenario: Four boxes and three arrows
- **WHEN** an agent calls `diagram.add` with shapes a, b, c, d and arrows a→b, b→c, c→d
- **THEN** `diagram.get` reports 7 non-text elements, each arrow's `from` and `to` name the box ids, and every box shows its label

#### Scenario: Arrow to an existing element
- **GIVEN** an element `s1` already on the canvas
- **WHEN** an agent adds one shape `n` and an arrow `n → s1`
- **THEN** the arrow is bound to `s1` and `s1` keeps its position

#### Scenario: Unknown endpoint
- **WHEN** an arrow names an id that is neither in the call nor on the canvas
- **THEN** nothing is drawn and the result code is `UNKNOWN_ID`

#### Scenario: The box grows to its label
- **WHEN** an agent adds a rectangle labelled "React page: one import + one wrapper" with no `width` and no `height`
- **THEN** the shape is wider than 200 and taller than 90, and no wider than 360

#### Scenario: A size below the label's need is raised
- **WHEN** an agent adds a rectangle labelled "Live tool registry, owned by the wrapper" with `width: 120` and `height: 40`
- **THEN** the shape is drawn at the size the label needs, not at 120×40

#### Scenario: No position given
- **GIVEN** an empty canvas
- **WHEN** an agent adds five labelled shapes with no `x` and no `y`
- **THEN** the first four are drawn side by side in one row from `x = 0` with 60 px between them, the fifth opens a second row 60 px below the tallest of them, and no two of the five overlap

#### Scenario: Placed and unplaced in one call
- **GIVEN** a canvas holding one element
- **WHEN** one call adds a shape at an `x` and `y` of its own and a shape without either
- **THEN** the placed shape is drawn exactly where the call put it and the unplaced one is drawn below both that shape and the element already on the canvas, overlapping neither
