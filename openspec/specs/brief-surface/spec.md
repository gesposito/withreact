# brief-surface Specification

## Purpose
The Brief pane of the Kickoff room: a document the person writes in while the agent reads it, adds to it and rewrites what the person has selected.

## Requirements

### Requirement: brief.get reads the document
`brief.get` SHALL take no arguments, carry `readOnlyHint: true` and `untrustedContentHint: true`, and return `{ markdown, headings: [{ level, text }], selection: { from, to, text }, words, signedOff }` computed from the live editor; `signedOff` SHALL be `null` or `{ at, note }`.

#### Scenario: Read after a human edit
- **GIVEN** the person typed "Teams of five" under the Audience heading
- **WHEN** an agent calls `brief.get`
- **THEN** `markdown` contains "Teams of five" and `headings` lists Goal, Audience, Scope and Risks

### Requirement: brief.insert adds markdown without touching existing text
`brief.insert` SHALL take `{ content (1-4000 chars of markdown), after_heading?, as? }`, carry `readOnlyHint: false`, insert the content at the end or directly under the first heading whose text contains `after_heading` (case-insensitive), keep the person's selection where it was, record the edit, and return `{ ok: true, blocks, where }`. An unmatched heading SHALL return `{ ok: false, error: { code: "NO_SUCH_HEADING" } }`.

#### Scenario: Insert under a heading
- **WHEN** an agent calls `brief.insert` with `{ content: "- Pricing page slips\n- Fonts blocked by CSP", after_heading: "risks" }`
- **THEN** two bullets appear directly under "Risks", the person's selection is unchanged and the result is `{ ok: true, blocks: 1, where: 'after "Risks"' }`

#### Scenario: Unknown heading
- **WHEN** `after_heading` matches no heading
- **THEN** nothing changes and the result code is `NO_SUCH_HEADING`

### Requirement: brief.set_heading restructures one block
`brief.set_heading` SHALL take `{ match, level (0-3), as? }`, carry `readOnlyHint: false`, turn the first paragraph or heading containing `match` into a heading of that level (0 for a paragraph), record the edit and return `{ ok: true, block, level }`; no match SHALL return `{ ok: false, error: { code: "NO_SUCH_BLOCK" } }`.

#### Scenario: Promote a paragraph
- **WHEN** an agent calls `brief.set_heading` with `{ match: "Open questions", level: 2 }`
- **THEN** that paragraph becomes an H2 and the result is `{ ok: true, block: "Open questions", level: 2 }`

### Requirement: brief.clear asks first
`brief.clear` SHALL take `{ as? }`, carry `readOnlyHint: false` and `consequentialHint: true`, confirm with the person showing the word count, and on confirmation empty the document and return `{ ok: true, removed_words }`; a decline SHALL return the decline failure with the reason and leave the document as it was.

#### Scenario: Declined
- **WHEN** the person declines with "I'm mid-sentence"
- **THEN** the document is unchanged and the result carries "I'm mid-sentence"

### Requirement: brief.replace_selection rewrites only what the person selected
`brief.replace_selection` SHALL live in the `brief.selection` scope, enabled while the editor holds a non-empty selection (sticky on the ChatGPT shim), take `{ text (1-2000 chars, inline markdown), as? }`, carry `readOnlyHint: false`, replace exactly the selected range, record the edit and return `{ ok: true, replaced, with }`; with a collapsed selection it SHALL return `{ ok: false, error: { code: "NO_SELECTION" } }`.

#### Scenario: Rewrite the selection
- **GIVEN** the person selected "we will try to ship soon"
- **WHEN** an agent calls `brief.replace_selection` with `{ text: "we ship on **Thursday**" }`
- **THEN** only that range is replaced, the rest of the document is byte-identical, and the result is `{ ok: true, replaced: "we will try to ship soon", with: "we ship on **Thursday**" }`

#### Scenario: Scope follows the selection
- **GIVEN** the `chrome152` preset
- **WHEN** the selection collapses
- **THEN** `brief.replace_selection` is no longer listed by `getTools()`

### Requirement: Signing off is a form the person submits
The pane SHALL carry a declarative form `brief.sign_off` with a `note` field; an agent's submit SHALL fill the note and answer `{ ok: true, filled: true }` without signing; the person's submit SHALL set `signedOff` to `{ at, note }`, show the stamp in the pane header and record the edit as the person's. On clients without declarative forms the button SHALL still work for the person.

#### Scenario: Agent fills, person signs
- **WHEN** an agent submits the form with `{ note: "Scope agreed with design" }` and then the person presses Sign off
- **THEN** the note is in the field before the press, and after it `brief.get` reports `signedOff.note` "Scope agreed with design"

### Requirement: The brief summarises itself for the room
The surface's summary SHALL be `{ headings: [{ level, text }], words, signedOff: boolean }` with at most 40 headings, read from the live editor.

#### Scenario: Summary in the snapshot
- **WHEN** `kickoff.snapshot` is called after the sample loads
- **THEN** `surfaces.brief` has four headings and `signedOff: false`

### Requirement: The brief persists and restores
The document SHALL be saved as editor JSON in `surfaces.brief.doc` with `signedOff`, within 300 ms of a change, and restored on load; the sample launch SHALL fill it with the sections Goal, Audience, Scope and Risks.

#### Scenario: Reload
- **WHEN** the person reloads after typing
- **THEN** the text and the sign-off state are back

### Requirement: The editor loads lazily in the browser only
The Tiptap bundle SHALL load after the room's first paint and never on the server; before it is ready the tools answer as `kickoff-surface-contract` requires.

#### Scenario: Before ready
- **WHEN** `brief.insert` is called before the editor mounted
- **THEN** the result code is `NOT_READY`
