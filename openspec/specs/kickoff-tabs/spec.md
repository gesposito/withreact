# kickoff-tabs Specification

## Purpose
Each editor of the launch room on a browser tab of its own, so an agent points at the tab whose tools it needs and the panel there answers with that editor's tools rather than the whole room's.

## Requirements

### Requirement: Each editor has a route of its own
`/kickoff/brief`, `/kickoff/diagram`, `/kickoff/page` and `/kickoff/plan` SHALL each render the launch room holding that one editor, over the same room under `kickoff:v1` that `/kickoff` shows: the header with the launch name, that pane filling the space between the header and the attribution footer, the agent panel, and the confirmation dialog. A single-editor page SHALL NOT name a focused pane, SHALL NOT offer "Reset layout" and SHALL NOT let the pane be dragged; "Start over" SHALL stay, and the footer SHALL credit that editor. `/kickoff` SHALL keep its four panes on the grid.

#### Scenario: The Brief on its own route
- **WHEN** a person opens `/kickoff/brief` with a launch stored
- **THEN** the Brief pane is the only pane, the header names the launch and no focused pane, and there is no "Reset layout" control

#### Scenario: The room is unchanged
- **WHEN** a person opens `/kickoff`
- **THEN** the four panes, the focused-pane line and "Reset layout" are there as before

### Requirement: A tab registers its own editor's tools only
A single-editor page SHALL register that surface's tools and nothing else: `kickoff.snapshot` and `kickoff.focus_pane` SHALL NOT be registered on it. Mounting the page SHALL be one tool-set change, as mounting the whole room is, and that set SHALL hold that surface's tools alone. Its panel catalog SHALL carry no `kickoff` group; its groups SHALL be that surface's own group — never tagged as the focused one, there being no other pane to be in — and its selection scope where it has one, and its withheld list SHALL be that surface's withheld capabilities followed by `kickoff.reset`.

#### Scenario: The Page tab lists the Page's tools
- **WHEN** the panel opens on `/kickoff/page`
- **THEN** every listed tool is a `page.*` tool, `kickoff.snapshot` and `kickoff.focus_pane` are absent from the registry and from the catalog, no group is named `kickoff`, and the `page` group is not tagged as focused even while the person is typing in it

#### Scenario: One tool-set change for a tab
- **WHEN** an editor's own page mounts on a client that counts tool-set changes
- **THEN** it has shown one tool set, and every tool in it is that editor's

#### Scenario: The room keeps its own tools
- **WHEN** the panel opens on `/kickoff`
- **THEN** `kickoff.snapshot` and `kickoff.focus_pane` are registered under the `kickoff` group beside every pane's tools

### Requirement: The nav crosses the room and its tabs
The room's header SHALL carry a nav linking `/kickoff` ("Room") and each editor's route, on the room and on every editor's page, marking the current one with `aria-current="page"`. The site's nav SHALL go on marking Kickoff as current on those pages: the two navs are two lists, each with a current item of its own, and each SHALL carry its own label.

#### Scenario: Current on a tab
- **WHEN** the header renders on `/kickoff/diagram`
- **THEN** the nav links Room, Brief, Diagram, Page and Plan, and Diagram carries `aria-current="page"`

#### Scenario: Two navs, each with its own current
- **WHEN** the header renders on `/kickoff/brief`
- **THEN** the products nav marks Kickoff with `aria-current="page"` and the room's nav marks Brief, and no other link in either carries the mark

#### Scenario: Current in the room
- **WHEN** the header renders on `/kickoff`
- **THEN** Room carries `aria-current="page"` and no editor's link does

### Requirement: A page freshens when the person comes back to it
A page of the room SHALL remember the exact value it last read from `kickoff:v1` or wrote to it. When the person comes back to the page — its tab becoming visible, its window taking the focus, or the browser restoring the page — and the key holds anything else — a room another tab wrote, whatever revision it carries, or nothing at all — the page SHALL replace its room with what the key holds and SHALL open its editors again on the slots it just read, so each editor shows the stored document and that editor's own read tool answers with it; a key holding no room SHALL empty the page, which SHALL NOT write the room it held back. A key holding what the page last read or wrote SHALL change nothing, and a page that is not visible SHALL read nothing. Nothing else about how the room is written or restored SHALL change.

#### Scenario: Another tab wrote
- **GIVEN** `/kickoff/brief` is open and `kickoff:v1` has since been written by another tab
- **WHEN** the person switches back to it and the page becomes visible
- **THEN** the page shows the stored room, the Brief editor shows the stored document and `brief.get` answers with it

#### Scenario: The next write lands in the editor that freshened
- **GIVEN** `/kickoff/brief` has just replaced its room with the stored one
- **WHEN** `brief.insert` is called
- **THEN** the line is added to the document the page is showing, and what the other tab wrote is still there

#### Scenario: An absent key empties the page
- **GIVEN** `/kickoff/brief` is open on a launch and another tab has since pressed "Start over", so `kickoff:v1` holds nothing
- **WHEN** the person switches back to it and the page becomes visible
- **THEN** the page shows the empty room with its offer of the sample launch, and the launch it held is not written back to the key

#### Scenario: Two windows side by side
- **GIVEN** the room is open in two windows, so neither is ever hidden, and the other window has since written `kickoff:v1`
- **WHEN** this window takes the focus
- **THEN** the page shows the stored room

#### Scenario: Storage has not moved
- **GIVEN** `kickoff:v1` holds exactly what the page last read from it or wrote to it
- **WHEN** the page becomes visible
- **THEN** the room in the page is unchanged and its editors are not opened again

#### Scenario: Another tab wrote at the same revision
- **GIVEN** this page and another tab have each changed their own room, so `kickoff:v1` holds a different room at the revision this page has counted to
- **WHEN** the person switches back to this page and it becomes visible
- **THEN** the page shows the stored room, because the revision a page counts is its own

### Requirement: The sample launch fills every editor from any page
The empty room SHALL offer "Load the sample launch" on every editor's page as well as in the room, and loading it SHALL fill all four surfaces' samples, so the other editors' pages hold the same launch.

#### Scenario: Loaded from one tab
- **WHEN** the person presses "Load the sample launch" on `/kickoff/brief`
- **THEN** `kickoff:v1` holds the launch with the brief, the diagram, the page and the plan slots of the sample

### Requirement: The published page has a route of its own
The copy the person's Publish leaves SHALL be read at `/kickoff/published`, and the stamp the pane shows SHALL link there; `/kickoff/page` SHALL be the Page editor's own page.

#### Scenario: The stamp leads to the published copy
- **WHEN** the person presses Publish in the Page pane
- **THEN** the "Published" stamp links to `/kickoff/published`

#### Scenario: The Page's route is its editor
- **WHEN** a person opens `/kickoff/page`
- **THEN** the Page editor is there with its own tools, not the published copy
