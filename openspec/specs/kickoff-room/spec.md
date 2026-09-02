# kickoff-room Specification

## Purpose
The launch room at `/kickoff`: the panes, what the person has focused, what persists, how the room starts and resets, and what the agent panel shows for it.

## Requirements

### Requirement: The room renders at /kickoff
`/kickoff` SHALL render the room: a header with the launch name, the focused pane's title and the WebMCP status, one pane per surface, the agent panel, and a footer naming each editor with its license.

#### Scenario: First render
- **WHEN** a person opens `/kickoff`
- **THEN** the header, the panes for Brief, Diagram and Page (and Plan when shipped), the panel tab and the attribution footer are visible

### Requirement: Panes are draggable and resizable from their header
Panes SHALL be draggable and resizable; a drag SHALL start only from the pane header, never from inside the editor body, so pointer gestures in an editor (text selection, drawing) are not captured. The layout SHALL persist and a "Reset layout" control SHALL restore the default.

#### Scenario: Pointer in the editor body does not move the pane
- **WHEN** the person drags inside the Diagram pane's canvas
- **THEN** the pane does not move and the drawing receives the gesture

#### Scenario: Layout persists
- **WHEN** the person moves the Page pane and reloads
- **THEN** the Page pane is where they left it

### Requirement: The focused pane is the one the person is in
The room SHALL mark as focused the pane that last received a pointer down or a focus event; the header SHALL show its title and the panel group for that surface SHALL carry a "focused" tag. Focus SHALL NOT enable or disable any tool.

#### Scenario: Focus follows the person
- **WHEN** the person clicks into the Brief editor
- **THEN** the header reads "Brief" and the panel's brief group carries the "focused" tag while every other surface's tools remain registered

### Requirement: The agent can point at a pane
`kickoff.focus_pane` (`readOnlyHint: false`, not destructive, no confirmation) SHALL take `{ surface }` and scroll that pane into view with a short pulse, without changing any content, returning `{ ok: true, surface }`; an unknown surface SHALL return `{ ok: false, error: { code: "NOT_FOUND" } }`.

#### Scenario: Pointing before editing
- **WHEN** an agent calls `kickoff.focus_pane` with `{ surface: "page" }`
- **THEN** the Page pane pulses and the result is `{ ok: true, surface: "page" }`

### Requirement: The room persists in the tab
The room SHALL save `{ version: 1, launch, layout, focused, surfaces, edits }` under the localStorage key `kickoff:v1` within 500 ms of a change and restore it on load; a stored value with another version SHALL be discarded and the empty room shown. `/kickoff` holds every editor, so every slot in the room it draws is its own: it SHALL go on writing the whole room it holds, its records and its revision with it. A page holding one editor SHALL write that editor's slot alone — see `kickoff-tabs`, "A page writes its own slot".

#### Scenario: Reload keeps the work
- **WHEN** the person reloads after the agent inserted blocks
- **THEN** the blocks, the layout and the edit records are back

#### Scenario: Unknown version is discarded
- **GIVEN** `kickoff:v1` holds `{ version: 2 }`
- **WHEN** the room loads
- **THEN** the empty room is shown and the stored value is replaced on the next change

### Requirement: The empty room offers the sample launch
On first visit the room SHALL be empty with a "Load the sample launch" control; loading it SHALL fill the brief with four sections, leave the diagram empty, put one hero on the page and three events on the plan. Loading the sample SHALL be a human action, not a tool.

#### Scenario: Sample launch
- **WHEN** the person presses "Load the sample launch"
- **THEN** the brief shows the four sections, the diagram stays empty, the page shows the hero and the snapshot's revision is 1

### Requirement: Starting over stays human
A "Start over" control SHALL clear `kickoff:v1` after the person confirms in the room's dialog. No tool SHALL clear the room; `kickoff.reset` SHALL be listed as withheld in the panel.

#### Scenario: Start over
- **WHEN** the person presses "Start over" and confirms
- **THEN** the room is empty and `kickoff:v1` is removed

### Requirement: The panel shows the room's tools by surface
The panel catalog SHALL have a group per surface plus `kickoff`, and a group for each selection scope with the hint "select in <surface>"; entries SHALL carry the badges read-only, asks-you, destructive and form where they apply and a sample argument object; the withheld list SHALL name `page.publish` ("publishing stays human"), `diagram.export` ("sharing a drawing stays human"), `plan.send_invites` ("inviting people stays human") and `kickoff.reset` ("starting over stays human").

#### Scenario: Catalog matches the registry
- **WHEN** the panel opens
- **THEN** every registered tool appears under its surface's group, no entry names an unregistered tool, and the four withheld names are listed with their reasons

### Requirement: The room's confirm dialog relays the reason
Confirmations SHALL open the room's dialog with the tool's title and detail, a reason field and Decline as the first control; the confirming control SHALL be inert for 400 ms after opening; declining SHALL return the typed reason (or "declined_by_user" when empty) to the tool.

#### Scenario: Decline with a reason
- **WHEN** the person types "keep the hero" and presses Decline
- **THEN** the tool receives the reason "keep the hero" and nothing changes

### Requirement: The tool set fits the shim's budget
Mounting the room SHALL cost one tool-set change and the registered descriptors SHALL total under 64 KB; enabling all selection scopes SHALL add at most one change each.

#### Scenario: Budget check
- **GIVEN** the testing fake with the `chatgpt` preset
- **WHEN** the room mounts and every selection scope is enabled once
- **THEN** the change count is at most four and the descriptor bytes are under 65536

### Requirement: Attribution is visible
The footer SHALL name Tiptap, Excalidraw, Puck, react-big-calendar (when shipped) and react-grid-layout with "MIT"; the README SHALL carry the same list with copyright lines.

#### Scenario: Footer
- **WHEN** the room renders
- **THEN** the footer text contains each shipped editor's name and "MIT"

### Requirement: A URL fragment focuses a pane on load
When `/kickoff` loads with a fragment naming a surface (`#brief`, `#diagram`, `#page`, `#plan`), the room SHALL focus that pane and scroll it into view once the room has rendered, so a Handoff item linked to `/kickoff#brief` lands on the Brief; an unknown fragment SHALL be ignored. The fragment SHALL NOT change any content or tool registration.

#### Scenario: Link from the tracker
- **GIVEN** a person follows a Handoff item whose `app` is `/kickoff#page`
- **WHEN** the room renders
- **THEN** the Page pane is focused and scrolled into view and the header reads "Page"

#### Scenario: Unknown fragment
- **GIVEN** the URL is `/kickoff#unknown`
- **WHEN** the room renders
- **THEN** the restored or default focus is kept and no error is shown
