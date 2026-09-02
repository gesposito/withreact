## MODIFIED Requirements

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
