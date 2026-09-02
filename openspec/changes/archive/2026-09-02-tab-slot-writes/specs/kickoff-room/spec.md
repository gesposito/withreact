## MODIFIED Requirements

### Requirement: The room persists in the tab
The room SHALL save `{ version: 1, launch, layout, focused, surfaces, edits }` under the localStorage key `kickoff:v1` within 500 ms of a change and restore it on load; a stored value with another version SHALL be discarded and the empty room shown. `/kickoff` holds every editor, so every slot in the room it draws is its own: it SHALL go on writing the whole room it holds, its records and its revision with it. A page holding one editor SHALL write that editor's slot alone — see `kickoff-tabs`, "A page writes its own slot".

#### Scenario: Reload keeps the work
- **WHEN** the person reloads after the agent inserted blocks
- **THEN** the blocks, the layout and the edit records are back

#### Scenario: Unknown version is discarded
- **GIVEN** `kickoff:v1` holds `{ version: 2 }`
- **WHEN** the room loads
- **THEN** the empty room is shown and the stored value is replaced on the next change
