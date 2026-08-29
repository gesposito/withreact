# kickoff-surface-contract Specification

## Purpose
Defines what a surface is to the Kickoff room: how its tools register, how the room reads it, how the agent's edits are marked, and how the person's selection scopes tools.

## Requirements

### Requirement: A surface declares itself to the room
A surface SHALL be described by a stable id (`brief`, `diagram`, `page`, `plan`), a title, a Tools part that registers its tools, a View part that renders its editor, catalog entries for the panel, a `summary()` for the room snapshot, and an initial state for the room store. The room SHALL render one pane per registered surface, in the order registered, titled with the surface's title.

#### Scenario: Registered surface appears as a pane
- **GIVEN** the room's surface list contains `brief` and `page`
- **WHEN** `/kickoff` renders
- **THEN** two panes titled "Brief" and "Page" are shown and the panel catalog contains a group for each

### Requirement: Tools register on room mount in one tool-set change
Every surface's tools SHALL register when the room mounts, in the same commit, even while the surface's View has not loaded. Mounting the room SHALL count as one tool-set change on every client.

#### Scenario: One change at mount on the ChatGPT preset
- **GIVEN** the testing fake with the `chatgpt` preset
- **WHEN** the room mounts with the brief, diagram and page surfaces
- **THEN** the fake records exactly one tool-set change containing every `brief.*`, `diagram.*`, `page.*` and `kickoff.*` tool

#### Scenario: Chrome sees the whole set at once
- **GIVEN** the testing fake with the `chrome152` preset
- **WHEN** the room mounts
- **THEN** `getTools()` lists every surface tool and each `inputSchema` parses as JSON

### Requirement: Calls before the View is ready fail typed
Until a surface's View has reported its editor ready, each of its mutating tools SHALL return `{ ok: false, error: { code: "NOT_READY", message } }` without changing state, and its read tools SHALL return `{ ready: false }` in place of content.

#### Scenario: Mutation before ready
- **GIVEN** the diagram View has not loaded
- **WHEN** an agent calls `diagram.add`
- **THEN** the result is `{ ok: false, error: { code: "NOT_READY" } }` and the room state is unchanged

### Requirement: Reads reflect the editor at call time
A surface's read tools and its `summary()` SHALL read the live editor state at the moment of the call, so an edit the person made with the keyboard or the pointer is visible to the next read without any save step.

#### Scenario: Human edit visible to the next read
- **GIVEN** the person typed a new heading in the brief
- **WHEN** an agent calls `brief.get`
- **THEN** the heading is in the result

### Requirement: Agent edits are marked and recorded
After a mutating tool changes a surface, the surface SHALL highlight the touched element ids for at least 1.5 seconds and the room SHALL append an edit record `{ at, surface, by, summary }`; the pane header SHALL show the latest record as "by · summary".

#### Scenario: Insert leaves a mark and a record
- **WHEN** `page.insert_block` inserts a block
- **THEN** the new block carries the highlight and the Page pane header reads the edit by the caller

### Requirement: Mutating tools accept a machine actor
Every mutating tool SHALL accept an optional `as` string (1-60 characters) naming a machine agent; the edit record and any per-element author field SHALL carry `as` when given and the browser agent's name otherwise. `as` SHALL be ignored on read tools.

#### Scenario: Named machine actor
- **WHEN** `diagram.add` is called with `as: "Claude Code"`
- **THEN** the edit record's `by` is "Claude Code" and the room snapshot lists "Claude Code" among `workers`

### Requirement: Annotations state what a tool does
Every mutating tool SHALL carry `readOnlyHint: false`; every read tool SHALL carry `readOnlyHint: true`; every destructive tool SHALL carry `consequentialHint: true` and confirm with the person before acting. A declined confirmation SHALL return a failure whose code marks the decline and whose message carries the person's reason verbatim, with no state change.

#### Scenario: Decline reaches the agent
- **GIVEN** `brief.clear` asked and the person declined with "keep it, I'm mid-sentence"
- **WHEN** the tool returns
- **THEN** the result is a failure carrying "keep it, I'm mid-sentence" and the document is unchanged

### Requirement: A selection scope follows the person's hand
A surface MAY declare one selection scope named `<id>.selection`; its tools SHALL be enabled only while the person holds a selection in that surface, and on the ChatGPT shim the scope SHALL stay registered after its first enable (sticky). A selection tool called without a selection SHALL return `{ ok: false, error: { code: "NO_SELECTION" } }`.

#### Scenario: Scope enables on selection
- **GIVEN** the testing fake with the `chrome152` preset
- **WHEN** the person selects text in the brief
- **THEN** `brief.replace_selection` appears in `getTools()`, and disappears when the selection collapses

#### Scenario: Sticky on the shim
- **GIVEN** the testing fake with the `chatgpt` preset and the scope enabled once
- **WHEN** the selection collapses
- **THEN** no tool-set change is recorded and `brief.replace_selection` answers `NO_SELECTION`

### Requirement: Views load lazily and only in the browser
A surface's editor bundle SHALL NOT be part of the route's initial JavaScript and SHALL never render on the server; while it loads, the pane SHALL show a skeleton with the surface title.

#### Scenario: Editor chunk is deferred
- **WHEN** `/kickoff` is built
- **THEN** the route's first-load JavaScript excludes the editor packages, and a browser run shows each editor chunk requested after first paint
