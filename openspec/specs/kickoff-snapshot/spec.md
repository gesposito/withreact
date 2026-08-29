# kickoff-snapshot Specification

## Purpose
One read-only call that returns the whole launch room, so an agent can plan across the brief, the diagram, the page and the plan without reading four surfaces one by one.

## Requirements

### Requirement: kickoff.snapshot reads the whole room
`kickoff.snapshot` SHALL take no arguments, carry `readOnlyHint: true` and `untrustedContentHint: true`, and return `{ launch: { name }, focused, revision, workers, withheld, surfaces }` where `surfaces` maps each registered surface id to its `summary()`: brief `{ headings, words, signedOff }`, diagram `{ count, bounds, labels }`, page `{ title, blocks: [{ id, type }], published }`, plan `{ events: [{ id, title, start }] }`. A surface whose View is not ready SHALL appear as `{ ready: false }`.

#### Scenario: Whole room in one read
- **GIVEN** the sample launch is loaded and every View is ready
- **WHEN** an agent calls `kickoff.snapshot`
- **THEN** the result has `surfaces.brief.headings` with four entries, `surfaces.diagram.count` of 0, one block in `surfaces.page.blocks`, and `withheld` naming `page.publish`

#### Scenario: Surface not ready
- **GIVEN** the diagram View has not loaded
- **WHEN** `kickoff.snapshot` is called
- **THEN** `surfaces.diagram` is `{ ready: false }` and the other surfaces are summarised

### Requirement: The snapshot is bounded
Each summary SHALL be bounded: at most 60 diagram labels, 100 page blocks, 50 plan events and 40 headings, each string truncated to 120 characters, so the whole result stays under 16 KB.

#### Scenario: Large diagram
- **GIVEN** a diagram with 200 labelled shapes
- **WHEN** `kickoff.snapshot` is called
- **THEN** `surfaces.diagram.count` is 200 and `labels` has 60 entries

### Requirement: The revision moves on every mutation
`revision` SHALL start at 0 for the empty room and increase by one for every change made through a tool or by the person in any surface, so an agent can tell whether the room moved since its last read.

#### Scenario: Human edit bumps the revision
- **GIVEN** the last snapshot reported revision 4
- **WHEN** the person drags an event on the plan
- **THEN** the next snapshot reports revision 5

### Requirement: The snapshot reads live state
The snapshot SHALL be computed at call time from each surface's editor, never from a cached copy.

#### Scenario: Fresh read
- **WHEN** the person types a heading and an agent calls `kickoff.snapshot` right after
- **THEN** the heading is in `surfaces.brief.headings`
