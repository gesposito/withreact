# tracker-links Specification

## Purpose
The link from an item to the app where its work happens, so a person can follow progress from the tracker and move across apps, and an agent can set it.

## Requirements

### Requirement: Items carry an app link
An item SHALL have an `app` field: null, or a site-relative route with an optional fragment (for example `/kickoff`, `/kickoff/brief` or `/kickoff#brief`). A value that does not start with a single `/`, contains a scheme, `//`, a backslash or an ASCII tab, LF or CR, or exceeds 200 characters SHALL be refused with `INVALID_INPUT`, and a value SHALL be accepted only when resolving it against an origin lands on that same origin. The codec SHALL read a missing `app`, or one the check refuses, as null.

#### Scenario: External link refused
- **WHEN** `item.link({ id: "t1", app: "https://example.com" })` runs
- **THEN** the result is `INVALID_INPUT` and `t1` is unchanged

#### Scenario: A link the URL parser would rewrite
- **WHEN** `item.link({ id: "t1", app: "/\evil.example" })` runs, whose backslash the URL parser reads as a slash
- **THEN** the result is `INVALID_INPUT` and `t1` is unchanged

#### Scenario: Older stored items
- **GIVEN** a stored tracker written before `app` existed
- **WHEN** it is read
- **THEN** every item has `app` null

### Requirement: item.create accepts app
`item.create` SHALL accept an optional `app` and store it on the new item.

#### Scenario: Create with a link
- **WHEN** `item.create({ title: "Draft the brief", app: "/kickoff#brief" })` runs
- **THEN** the new item's `app` is `/kickoff#brief`

### Requirement: item.link
`item.link({ id, app, as? })` SHALL set or clear (empty string) the item's link on any item that is not done, without asking the person, leaving a decision note "Linked to <app>" or "Link removed", and SHALL return the single-item result.

#### Scenario: Link set by a machine agent
- **WHEN** `item.link({ id: "t2", app: "/kickoff#page", as: "Claude Code" })` runs
- **THEN** `t2.app` is `/kickoff#page` and its last note is "Linked to /kickoff#page" by Claude Code

### Requirement: Snapshot and views carry the link
The item view returned by every tool and listed by `tracker.snapshot` SHALL include `app`.

#### Scenario: Snapshot shows links
- **GIVEN** `t2` links to `/kickoff#page`
- **WHEN** `tracker.snapshot({})` runs
- **THEN** the entry for `t2` has `app` `/kickoff#page`

### Requirement: Card renders the link
A card whose item has a link SHALL render it as a link labelled by the product and pane, opening in the same tab; a pane addressed by its own route (`/kickoff/page`) and a pane addressed by a fragment of the room (`/kickoff#page`) SHALL both read `Kickoff · Page`, and `/handoff` SHALL read `Handoff`; items without a link SHALL show nothing.

#### Scenario: Link label
- **GIVEN** `t2.app` is `/kickoff/page`
- **WHEN** its card renders
- **THEN** it shows a link "Kickoff · Page" with `href="/kickoff/page"`

#### Scenario: A pane addressed in the room
- **GIVEN** `t3.app` is `/kickoff#page`
- **WHEN** its card renders
- **THEN** it shows a link "Kickoff · Page" with `href="/kickoff#page"`

#### Scenario: The tracker's own route
- **GIVEN** an item linked to `/handoff`
- **WHEN** its card renders
- **THEN** the link reads `Handoff`

### Requirement: Progress by app
The queue head SHALL show, per linked app, the count of open items and of done items, as a chip that filters the queue to that app when pressed.

#### Scenario: App chip
- **GIVEN** three open items and one done item link to `/kickoff`
- **WHEN** the queue head renders
- **THEN** it shows a chip "Kickoff 3 open · 1 done" and pressing it lists only those four
