## MODIFIED Requirements

### Requirement: Item from a change
Each seeded item SHALL have the title `<repo> / <change-name>`, the detail from the first sentence of the proposal's Why plus the task count, a priority from a small map (`core-registry`, `react-bindings`, `site-shell`, `handoff-tracker`, `kickoff-room` P1; `plan-surface`, `qa-drivers` P3; else P2), `createdAt` from the change's creation date, and a status from progress: no task checked → inbox unassigned; some checked → in progress assigned to the machine actor "Coding agent" with a progress note "<k>/<n> tasks"; all checked and not archived → in review with a review note "all <n> tasks checked; archive pending"; archived → done with `closedAt` the archive date and a "Closed" note by You.

#### Scenario: Partially done change
- **GIVEN** `core-registry` has 4 of 12 tasks checked
- **WHEN** the seed is generated
- **THEN** its item is in progress, assigned to Coding agent, with a note "4/12 tasks"

#### Scenario: Archived change
- **GIVEN** `site-shell` was archived on 2026-08-30
- **WHEN** the seed is generated
- **THEN** its item is done with `closedAt` on that date
