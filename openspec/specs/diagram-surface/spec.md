# diagram-surface Specification

## Purpose
The Diagram pane of the Kickoff room: a whiteboard the agent can draw labelled shapes and bound arrows on while the person moves and edits them by hand.

## Requirements

### Requirement: diagram.get reads the canvas
`diagram.get` SHALL take no arguments, carry `readOnlyHint: true` and `untrustedContentHint: true`, and return `{ count, bounds: { x, y, width, height } | null, elements }` where each element is `{ id, type, x, y, width, height }` plus `label` for shapes, `text` and `containerId` for text, `from` and `to` for arrows, and `by` when an agent added it; deleted elements SHALL be excluded and coordinates rounded to integers.

#### Scenario: Human move visible to the next read
- **GIVEN** the person dragged the "Agent" box 200 units right
- **WHEN** an agent calls `diagram.get`
- **THEN** that element's `x` is 200 larger than in the previous read

### Requirement: diagram.add draws shapes and bound arrows in one call
`diagram.add` SHALL take `{ shapes?: [{ id?, type: rectangle|ellipse|diamond|text, x?, y?, width?, height?, label?, backgroundColor?, strokeColor? }] (max 60), arrows?: [{ from, to, label? }] (max 60), as? }`, carry `readOnlyHint: false`, create the shapes (transparent fill, #1e1e1e stroke) with their labels bound inside, create arrows bound to shapes from this call or existing ids, scroll the view to the new elements, stamp `by`, record the edit, highlight the new ids and return `{ ok: true, added: [{ id, type }], count }`. An empty call SHALL return `EMPTY`; an unknown arrow endpoint SHALL return `{ ok: false, error: { code: "UNKNOWN_ID" } }` and draw nothing.

A labelled shape SHALL be at least as large as its label needs. The label SHALL be wrapped at 25 characters per line — the most a rectangle 360 px wide holds — and measured at the editor's font size 20 — about 11 px per character and 25 px per line — with 40 px of padding on each side, so a label never asks a rectangle for more than 360 px of width and more words make more lines instead. That measured width SHALL then be scaled by the shape holding the label, because the editor gives bound text all of a rectangle's width but only about `√2 / 2` of an ellipse's and half of a diamond's: unchanged for a rectangle, `√2` times for an ellipse and twice for a diamond. The shape's width SHALL be the larger of the caller's `width` (200 when it is left out) and that scaled width; its height SHALL be the larger of the caller's `height` (90 when it is left out) and the measured height. The caller's `width` and `height` are minimums and SHALL NOT clip a label. A `text` shape SHALL keep the size the editor measures for its own words: `width` and `height` are accepted for it and ignored, which its schema descriptions SHALL say.

`x` and `y` SHALL be optional and are given together. A shape carrying both SHALL be drawn where the caller put it. A shape carrying one of the two is not carrying half a position: it SHALL be treated as a shape carrying neither, which its schema descriptions SHALL say. A shape the caller did not place SHALL be placed by the pane in a block opening at `x = 0`, 80 px below the bottom of every element already on the canvas — at `y = 0` on an empty canvas — and below the shapes the same call placed itself, so an unplaced shape never overlaps a placed one.

Inside that block the pane SHALL rank the shapes it places by the arrows of the same call that run between two of them: a shape no such arrow enters ranks 0, every other shape ranks one past the furthest shape that reaches it, and an arrow that would close a cycle is dropped where it is met. Each rank SHALL be a column, left to right, 80 px apart and as wide as its widest box, its shapes stacked top to bottom in call order 40 px apart and a box narrower than its column centred across it. The shapes no such arrow touches SHALL go below the columns, in rows of at most four, 60 px between shapes and between rows.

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
- **THEN** the shape is 344 px wide and 130 px tall — wider than 200, taller than 90 and no wider than 360

#### Scenario: An ellipse and a diamond get the wider box their shape needs
- **WHEN** an agent adds a rectangle, an ellipse and a diamond all labelled "Live tool registry, owned by the wrapper" with no `width` and no `height`
- **THEN** the rectangle is 355 px wide, the ellipse 503 px and the diamond 710 px, all three 130 px tall, and the text room the editor leaves inside each holds the label's widest line

#### Scenario: A size below the label's need is raised
- **WHEN** an agent adds a rectangle labelled "Live tool registry, owned by the wrapper" with `width: 120` and `height: 40`
- **THEN** the shape is drawn at the size the label needs, not at 120×40

#### Scenario: Four shapes in a chain make four columns
- **GIVEN** an empty canvas
- **WHEN** an agent adds four labelled shapes with no `x` and no `y` and the arrows a→b, b→c, c→d
- **THEN** the four are drawn in four columns from `x = 0`, left to right in the order the arrows run, 80 px between one column's right edge and the next column's left edge, all four at the same `y`, and no two of them overlap

#### Scenario: Two shapes with no arrows sit in a row below
- **GIVEN** an empty canvas
- **WHEN** an agent adds four labelled shapes with no `x` and no `y` and one arrow a→b
- **THEN** a and b are drawn in two columns and c and d are drawn side by side in a row from `x = 0` below them, 60 px apart, overlapping neither column

#### Scenario: A mix keeps placed shapes where they are
- **GIVEN** a canvas holding one element
- **WHEN** one call adds a shape at an `x` and `y` of its own and a shape without either
- **THEN** the placed shape is drawn exactly where the call put it and the unplaced one is drawn below both that shape and the element already on the canvas, overlapping neither

### Requirement: diagram.fit only moves the view
`diagram.fit` SHALL take `{}`, carry `readOnlyHint: false`, scroll and zoom so the whole drawing is visible without changing any element, and return `{ ok: true, elements, zoom }`.

#### Scenario: Fit
- **WHEN** an agent calls `diagram.fit`
- **THEN** every element is inside the viewport and `diagram.get` reports the same elements as before

### Requirement: diagram.clear asks first
`diagram.clear` SHALL take `{ as? }`, carry `readOnlyHint: false` and `consequentialHint: true`, confirm with the person showing the element count (undo stays available to them), and on confirmation remove every element and return `{ ok: true, removed }`; an empty canvas SHALL return `{ ok: true, removed: 0, unchanged: true }` without asking; a decline SHALL return the decline failure with the reason and change nothing.

#### Scenario: Declined
- **WHEN** the person declines with "that's the final sketch"
- **THEN** the canvas is unchanged and the result carries "that's the final sketch"

### Requirement: Export stays human
No tool SHALL export or download the drawing; the panel SHALL list `diagram.export` as withheld with "sharing a drawing stays human"; Excalidraw's own export menu SHALL remain available to the person.

#### Scenario: Withheld listed
- **WHEN** the panel opens on the room
- **THEN** `diagram.export` appears under withheld and is absent from `getTools()`

### Requirement: The diagram summarises itself for the room
The surface's summary SHALL be `{ count, bounds, labels }` with `labels` the first 60 shape labels and arrow labels in creation order.

#### Scenario: Summary in the snapshot
- **WHEN** `kickoff.snapshot` runs after the four-box add
- **THEN** `surfaces.diagram.count` is at least 7 and `labels` contains "Browser" and "Agent"

### Requirement: The drawing persists and restores
Non-deleted elements SHALL be saved to `surfaces.diagram.elements` within 300 ms of a scene change and restored as the initial scene on load; the sample launch SHALL leave the diagram empty.

#### Scenario: Reload
- **WHEN** the person reloads after the agent drew
- **THEN** the same elements with their ids are on the canvas

### Requirement: Assets are served from this origin
Excalidraw's fonts SHALL load from `/excalidraw/fonts/` on the site's own origin, never from a third-party CDN, and the canvas SHALL render labels with those fonts.

#### Scenario: No third-party font request
- **WHEN** the Diagram pane renders a labelled shape
- **THEN** every font request goes to the site's origin and none to unpkg or esm.sh

### Requirement: The canvas loads lazily in the browser only
The Excalidraw bundle SHALL load after the room's first paint and never on the server; before it is ready the tools answer as `kickoff-surface-contract` requires.

#### Scenario: Before ready
- **WHEN** `diagram.add` is called before the canvas mounted
- **THEN** the result code is `NOT_READY`
