## MODIFIED Requirements

### Requirement: diagram.add draws shapes and bound arrows in one call
`diagram.add` SHALL take `{ shapes?: [{ id?, type: rectangle|ellipse|diamond|text, x?, y?, width?, height?, label?, backgroundColor?, strokeColor? }] (max 60), arrows?: [{ from, to, label? }] (max 60), as? }`, carry `readOnlyHint: false`, create the shapes (transparent fill, #1e1e1e stroke) with their labels bound inside, create arrows bound to shapes from this call or existing ids, scroll the view to the new elements, stamp `by`, record the edit, highlight the new ids and return `{ ok: true, added: [{ id, type }], count }`. An empty call SHALL return `EMPTY`; an unknown arrow endpoint SHALL return `{ ok: false, error: { code: "UNKNOWN_ID" } }` and draw nothing.

The editor measures a bound label with the font that is loaded at the moment the call is converted and draws it with the font that arrives afterwards, so a label measured in a fallback is drawn wider than the box built for it. The pane SHALL start loading the font the editor draws bound labels in — Excalifont at font size 20, the editor's own default — as soon as its canvas is ready, and `diagram.add` SHALL wait for that same load before it converts anything, for at most 1500 ms, so a font that never loads slows a call rather than holding it.

A labelled shape SHALL be at least as large as its label needs. The label SHALL be wrapped at 25 characters per line — the most a rectangle 360 px wide holds — and measured at the editor's font size 20 — about 11 px per character and 25 px per line — with 40 px of padding on each side, so a label never asks a rectangle for more than 360 px of width and more words make more lines instead. That measured width SHALL then be scaled by the shape holding the label, because the editor gives bound text all of a rectangle's width but only about `√2 / 2` of an ellipse's and half of a diamond's: unchanged for a rectangle, `√2` times for an ellipse and twice for a diamond. The shape's width SHALL be the larger of the caller's `width` (200 when it is left out) and that scaled width; its height SHALL be the larger of the caller's `height` (90 when it is left out) and the measured height. The caller's `width` and `height` are minimums and SHALL NOT clip a label. A `text` shape SHALL keep the size the editor measures for its own words: `width` and `height` are accepted for it and ignored, which its schema descriptions SHALL say.

An arrow's label SHALL be wrapped at 34 characters per line on word boundaries — the most a label 380 px wide holds — and drawn as those lines. It is measured at the same 11 px per character and 25 px per line, with no padding, because an arrow's label has no box around it. A sentence stays on one line, which is what keeps it clear of the label on an arrow running back beside it: the two are only 30 % of a box's height apart, and a label of two lines is taller than that.

`x` and `y` SHALL be optional and are given together. A shape carrying both SHALL be drawn where the caller put it. A shape carrying one of the two is not carrying half a position: it SHALL be treated as a shape carrying neither, which its schema descriptions SHALL say. A shape the caller did not place SHALL be placed by the pane in a block opening at `x = 0`, 80 px below the bottom of every element already on the canvas — at `y = 0` on an empty canvas — and below the shapes the same call placed itself, so an unplaced shape never overlaps a placed one.

Inside that block the pane SHALL rank the shapes it places by the arrows of the same call that run between two of them: a shape no such arrow enters ranks 0, every other shape ranks one past the furthest shape that reaches it, and an arrow that would close a cycle is dropped where it is met. Each rank SHALL be a column, left to right and as wide as its widest box, its shapes stacked top to bottom in call order 40 px apart and a box narrower than its column centred across it. The gap between two adjacent columns SHALL be the larger of 80 px and the room the widest label of the arrows running between those two columns needs, plus 40 px, so an arrow's label sits in the gap it crosses rather than on the boxes beside it. A label of at most 220 px needs its own width; a wider one needs `⌈width / 0.7⌉`, because the editor gives a bound arrow label 220 px whatever its arrow and 70 % of the arrow's width past that, and re-wraps a label that does not fit — so a gap sized to the label alone would turn a label the pane put on one line into two. The shapes no such arrow touches SHALL go below the columns, in rows of at most four, 60 px between shapes and between rows.

An arrow SHALL leave the middle of the edge of its source that faces its target and land on the middle of the edge facing back. When two arrows of the same call run between the same pair of shapes in opposite directions, the one the call lists first SHALL attach 35 % along both facing edges and the other 65 % along them, so the two run parallel and their labels sit apart rather than on each other.

An arrow whose two ends are more than one column apart, both of them shapes the pane placed, SHALL instead be drawn as a run of four points: out of the middle of its source's top edge, up to a lane above the columns, across, and down into the middle of its target's top edge, so it clears the boxes between its ends. The first such arrow's lane SHALL sit 40 px above the top of the columns and each later one 24 px above the last, in the order the call lists them; the arrow's label sits on the horizontal run, and both ends stay bound to their shapes.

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

#### Scenario: Labels are measured with the label font
- **GIVEN** a fresh tab whose canvas has drawn no label yet, so the label font has not been asked for
- **WHEN** an agent's first `diagram.add` draws labelled shapes
- **THEN** the call waits for that font before it draws, and every bound label is no wider than the room its container leaves it — `w − 10` of a rectangle, `round(w / 2 · √2) − 10` of an ellipse and `round(w / 2) − 10` of a diamond — and a font that never loads lets the call draw after 1500 ms rather than holding it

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
- **THEN** the four are drawn in four columns from `x = 0`, left to right in the order the arrows run, 80 px between one column's right edge and the next column's left edge because no arrow between them carries a label, all four at the same `y`, and no two of them overlap

#### Scenario: Arrow labels get their gap
- **GIVEN** an empty canvas
- **WHEN** an agent adds two labelled shapes with no `x` and no `y` and one arrow between them labelled "asks before anything destructive"
- **THEN** the label is drawn on one line and the gap between the two columns is 543 px — the 503 px of arrow its 352 px of label needs, and 40 px of air — rather than the 80 px a gap is at least

#### Scenario: Opposite arrows run apart
- **GIVEN** an empty canvas
- **WHEN** an agent adds two labelled shapes with no `x` and no `y` and an arrow each way between them
- **THEN** the arrow the call lists first leaves and lands 35 % down the facing edges and the other leaves and lands 65 % down them, so the two run parallel and neither label sits on the other

#### Scenario: An arrow that skips a column goes over the top
- **GIVEN** an empty canvas
- **WHEN** an agent adds three labelled shapes with no `x` and no `y`, the arrows a→b and b→c that rank them into three columns, and an arrow a→c
- **THEN** a→c is drawn as four points — up out of the middle of a's top edge to a lane 40 px above the top of the columns, across, and down into the middle of c's top edge — it crosses no box between its ends, its label sits on the horizontal run, and both its ends are bound to a and c

#### Scenario: Two shapes with no arrows sit in a row below
- **GIVEN** an empty canvas
- **WHEN** an agent adds four labelled shapes with no `x` and no `y` and one arrow a→b
- **THEN** a and b are drawn in two columns and c and d are drawn side by side in a row from `x = 0` below them, 60 px apart, overlapping neither column

#### Scenario: A mix keeps placed shapes where they are
- **GIVEN** a canvas holding one element
- **WHEN** one call adds a shape at an `x` and `y` of its own and a shape without either
- **THEN** the placed shape is drawn exactly where the call put it and the unplaced one is drawn below both that shape and the element already on the canvas, overlapping neither
