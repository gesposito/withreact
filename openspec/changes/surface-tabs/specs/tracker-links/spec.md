## MODIFIED Requirements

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

### Requirement: Card renders the link
A card whose item has a link SHALL render it as a link labelled by the product and pane, opening in the same tab; a pane addressed by its own route (`/kickoff/page`) and a pane addressed by a fragment of the room (`/kickoff#page`) SHALL both read `Kickoff · Page`, and `/` SHALL read `Handoff`; items without a link SHALL show nothing.

#### Scenario: Link label
- **GIVEN** `t2.app` is `/kickoff/page`
- **WHEN** its card renders
- **THEN** it shows a link "Kickoff · Page" with `href="/kickoff/page"`

#### Scenario: A pane addressed in the room
- **GIVEN** `t3.app` is `/kickoff#page`
- **WHEN** its card renders
- **THEN** it shows a link "Kickoff · Page" with `href="/kickoff#page"`
