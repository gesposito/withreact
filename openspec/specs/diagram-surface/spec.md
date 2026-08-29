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
`diagram.add` SHALL take `{ shapes?: [{ id?, type: rectangle|ellipse|diamond|text, x, y, width?, height?, label?, backgroundColor?, strokeColor? }] (max 60), arrows?: [{ from, to, label? }] (max 60), as? }`, carry `readOnlyHint: false`, create the shapes (defaults 200×90, transparent fill, #1e1e1e stroke) with their labels bound inside, create arrows bound to shapes from this call or existing ids, scroll the view to the new elements, stamp `by`, record the edit, highlight the new ids and return `{ ok: true, added: [{ id, type }], count }`. An empty call SHALL return `EMPTY`; an unknown arrow endpoint SHALL return `{ ok: false, error: { code: "UNKNOWN_ID" } }` and draw nothing.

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
