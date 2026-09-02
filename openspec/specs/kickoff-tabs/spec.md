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
A page of the room SHALL remember the exact value it last read from `kickoff:v1` or wrote to it. When the person comes back to the page — its tab becoming visible, its window taking the focus, or the browser restoring the page — and the key holds anything else — a room another tab wrote, whatever revision it carries, or nothing at all — the page SHALL replace its room with what the key holds and SHALL open its editors again on the slots it just read, so each editor shows the stored document and that editor's own read tool answers with it; a key holding no room SHALL empty the page, which SHALL NOT write the room it held back. A key holding what the page last read or wrote SHALL change nothing, and a page that is not visible SHALL read nothing. A change of the page's own still waiting on its write timer SHALL reach the key before the page reads it back, so the value read holds that change rather than replacing it. Nothing else about how the room is restored SHALL change; what a page writes back is "A page writes its own slot".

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

#### Scenario: A pending edit is written before the page reads the key back
- **GIVEN** a caller has just written through `/kickoff/plan`, so its change is still waiting on the write timer, and `kickoff:v1` has since been written by another tab
- **WHEN** the person comes back to the page
- **THEN** the key holds the other tab's slot and record beside this page's own, and the page shows both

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

### Requirement: A page writes its own slot
A page holding one editor SHALL write that editor's slot into `kickoff:v1` and nothing else. When a change of its own reaches the key, the page SHALL read what the key holds and write back that room with three things replaced: `surfaces` carrying its own editor's slot in place of the stored one, its own edit records — the ones it has produced since it last read from the key or wrote to it, never one already stored, and never more records than the room keeps — appended to the stored ones, and the revision one past the stored revision. The launch, the layout, the focused pane and the other three editors' slots SHALL be left as the key holds them. A page whose own slot and own records have not moved since it last read or wrote SHALL write nothing. A page that has merged SHALL hold the room it wrote: the stored launch, layout, focused pane and the other three slots, and the merged records, beside its own slot. Its editors SHALL NOT be opened again for it — the slot they are showing is the one that was written.

A key holding no room the page can read SHALL be filled with the whole room the page holds while the page has itself read or written nothing there — the launch it has just loaded, which no other page has yet. Otherwise such a key is another page's "Start over": the page SHALL write nothing and SHALL keep the room it holds, the change that has just reached it included, so the call that made that change stands. The page SHALL empty when the person comes back to it, as it does whenever it returns to a key that has been cleared.

`/kickoff` holds every editor, so every slot is its own: it goes on writing the whole room, which is `kickoff-room`'s "The room persists in the tab".

#### Scenario: A write from a page that is not in front keeps what another wrote
- **GIVEN** `/kickoff/plan` is open on a launch and `kickoff:v1` has since been written by the Brief tab, with a brief slot and an edit record of its own
- **WHEN** a caller writes through `plan.add_event` while the Plan page is not in front, so it has not read the key again
- **THEN** the stored room holds the Brief tab's slot and its record, the Plan's new event and its record, and a revision one past the one the Brief tab left

#### Scenario: Two pages write in turn
- **GIVEN** an editor's page and another editor's page are open on one launch and neither comes to the front
- **WHEN** one of them writes and then the other does
- **THEN** the stored room holds both editors' slots and both edit records, and its revision has moved twice

#### Scenario: A focus change writes nothing
- **GIVEN** `/kickoff/brief` is open and another page has since written the brief slot, which this page has not read
- **WHEN** the person puts the focus in the pane, the layout moves, and the page reads the key back
- **THEN** the key still holds what the other page wrote, and the stored revision has not moved

#### Scenario: After a merge write the page holds the stored launch and the other slots
- **GIVEN** `/kickoff/brief` is open and, while it was not in front, another tab has written `kickoff:v1` with a launch of its own and a plan slot
- **WHEN** a caller writes through `brief.add`
- **THEN** the page shows that launch and holds that plan slot beside the line it added, its editor is not opened again, and coming back to the page reads nothing new

#### Scenario: The room writes every slot
- **GIVEN** `/kickoff` is open on a launch
- **WHEN** a caller writes in one of its panes
- **THEN** the stored room is the room's own: all four slots, its edit records and the revision it counted

#### Scenario: An absent key at write time keeps the page until it returns
- **GIVEN** `/kickoff/plan` is open on a launch and not in front, and another tab has since pressed "Start over", so `kickoff:v1` holds nothing
- **WHEN** a caller writes through `plan.add_event`
- **THEN** the call answers ok, the key still holds nothing, the page goes on showing the launch and the event just booked, and it shows the empty room with its offer of the sample launch once the person comes back to it

#### Scenario: A launch loaded where the key held nothing
- **GIVEN** `/kickoff/brief` is open and `kickoff:v1` holds nothing
- **WHEN** the person loads the sample launch
- **THEN** the key holds that launch with the brief, the diagram, the page and the plan slots of the sample
