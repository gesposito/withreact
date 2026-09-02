# page-surface Specification

## Purpose
The Page pane of the Kickoff room: a page builder where the agent inserts, edits and points at blocks while the person arranges them, and where publishing is the person's press.

## Requirements

### Requirement: page.get reads the page
`page.get` SHALL take no arguments, carry `readOnlyHint: true` and `untrustedContentHint: true`, and return `{ title, blocks: [{ id, index, type, props, by? }], blockTypes, published: { at } | null }` from the live editor data, where `blockTypes` lists the insertable types with their prop names.

#### Scenario: Human reorder visible to the next read
- **GIVEN** the person dragged the Pricing block above Features
- **WHEN** an agent calls `page.get`
- **THEN** Pricing has the lower `index`

### Requirement: page.insert_block adds a block
`page.insert_block` SHALL take `{ type (one of the block types), props?, index?, as? }`, carry `readOnlyHint: false`, merge `props` over the type's defaults, insert at `index` or the end, stamp `by`, record the edit, highlight the block and return `{ ok: true, id, index }`; an unknown type SHALL be refused by the schema.

#### Scenario: Insert pricing
- **WHEN** an agent calls `page.insert_block` with `{ type: "Pricing", props: { tiers: [{ name: "Team", price: "$12" }] } }`
- **THEN** a Pricing block with that tier is the last block, glows, and the result carries its id

### Requirement: page.update_block merges props
`page.update_block` SHALL take `{ id, props, as? }`, carry `readOnlyHint: false`, merge `props` into the block keeping its id and type, record the edit, highlight it and return `{ ok: true, id }`; an unknown id SHALL return `{ ok: false, error: { code: "NOT_FOUND" } }`.

#### Scenario: Rewrite the hero title
- **WHEN** an agent calls `page.update_block` with `{ id: "Hero-1", props: { title: "Ship on Thursday" } }`
- **THEN** the hero shows "Ship on Thursday" and its other props are unchanged

### Requirement: page.focus_block points at a block
`page.focus_block` SHALL take `{ id }`, carry `readOnlyHint: false`, select the block in the editor so its fields open, scroll it into view, change no content and return `{ ok: true, id, index }`; an unknown id SHALL return `NOT_FOUND`.

#### Scenario: Pointing
- **WHEN** an agent calls `page.focus_block` with `{ id: "Hero-1" }`
- **THEN** the hero is the selected block, its fields are visible and `page.get` reports the same blocks as before

### Requirement: page.remove_block asks first
`page.remove_block` SHALL take `{ id, as? }`, carry `readOnlyHint: false` and `consequentialHint: true`, confirm with the person showing the block's type and props, and on confirmation remove it and return `{ ok: true, removed: id }`; a decline SHALL return the decline failure with the reason and change nothing; an unknown id SHALL return `NOT_FOUND` without asking.

#### Scenario: Decline quoted back
- **WHEN** the agent asks to remove `Hero-1` and the person declines with "keep the hero"
- **THEN** the hero stays and the result carries "keep the hero"

### Requirement: Publishing is the person's press
No tool SHALL publish the page; the panel SHALL list `page.publish` as withheld with "publishing stays human". The pane SHALL show a Publish button marked "withheld from agents"; pressing it SHALL store a published copy with a timestamp, show "Published" in the pane header, and `/kickoff/published` SHALL render that copy read-only from the tab's storage (an unpublished page SHALL show "Nothing published yet").

#### Scenario: Publish
- **WHEN** the person presses Publish
- **THEN** `page.get` reports `published.at`, the header shows "Published", and `/kickoff/published` renders the blocks

#### Scenario: Withheld
- **WHEN** the panel opens
- **THEN** `page.publish` is listed under withheld and absent from `getTools()`

### Requirement: Six block types
The page SHALL offer Hero (title, description), Heading (text, level), Text (text), Features (items: [{ title, text }]), Pricing (tiers: [{ name, price, note }]) and CTA (label, href, note), each with defaults, editable by the person in the editor's fields and by the agent through props.

#### Scenario: Types listed
- **WHEN** an agent calls `page.get`
- **THEN** `blockTypes` names the six types with their prop names

### Requirement: The page summarises itself for the room
The surface's summary SHALL be `{ title, blocks: [{ id, type }] (max 100), published: boolean }`.

#### Scenario: Summary in the snapshot
- **WHEN** `kickoff.snapshot` runs after the sample loads
- **THEN** `surfaces.page.blocks` has one Hero and `published` is false

### Requirement: The page persists and restores
The editor data and the published copy SHALL be saved to `surfaces.page` within 300 ms of a change and restored on load; the sample launch SHALL put one Hero on the page.

#### Scenario: Reload
- **WHEN** the person reloads after the agent inserted blocks and they published
- **THEN** the blocks and the published stamp are back

### Requirement: The editor loads lazily in the browser only
The Puck bundle SHALL load after the room's first paint and never on the server; before it is ready the tools answer as `kickoff-surface-contract` requires.

#### Scenario: Before ready
- **WHEN** `page.insert_block` is called before the editor mounted
- **THEN** the result code is `NOT_READY`
