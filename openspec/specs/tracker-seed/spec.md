# tracker-seed Specification

## Purpose
The build plan of this entry as tracker items: a seed generated from the OpenSpec changes of both repos, imported into an empty tracker so the work on withreact and the library can be followed from Handoff.

## Requirements

### Requirement: Seed file
`public/seed/handoff.json` SHALL be a stored tracker (items, sprint null, revision, counters) that the codec reads unchanged, plus `generatedAt` and `sources` (the two repo names and their HEAD commits, never a filesystem path), with one item per OpenSpec change in the `react-model-context` repository (read from `../react-model-context`) and this repo, ordered by repo (packages first) then by the change's creation date then by name.

#### Scenario: Codec reads the seed
- **WHEN** the seed file is read through the tracker's codec
- **THEN** every change of both repos is an item and the counters exceed the highest ids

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

### Requirement: App links in the seed
Seeded items for this repo's changes SHALL link to the app: `site-shell` and `handoff-tracker` to `/`, `kickoff-room` to `/kickoff`, `<name>-surface` to `/kickoff#<name>`, `qa-drivers` to none; the packages repo's items SHALL have no link and SHALL name the package path in the detail.

#### Scenario: Surface link
- **WHEN** the seed is generated
- **THEN** the `brief-surface` item links to `/kickoff#brief`

### Requirement: Generator is safe to run anywhere
`bun run seed` SHALL regenerate the file deterministically (same inputs, same bytes except `generatedAt`) and, when the sibling repo is missing, SHALL keep the packages items from the existing file, print a notice and exit 0.

#### Scenario: Sibling missing
- **GIVEN** `../react-model-context` does not exist
- **WHEN** `bun run seed` runs
- **THEN** the file's packages items are unchanged, this repo's items are refreshed and the exit code is 0

### Requirement: First load imports the seed
When the page mounts and no tracker is stored under its key, the page SHALL fetch the seed and hydrate from it; when a tracker is stored (even an empty one after a reset), the seed SHALL not be imported automatically.

#### Scenario: Fresh visitor
- **GIVEN** localStorage has no `handoff-tracker:v1`
- **WHEN** the page mounts
- **THEN** the queue shows the seeded items and the key is now stored

#### Scenario: Returning visitor
- **GIVEN** localStorage holds a tracker with the sample
- **WHEN** the page mounts
- **THEN** the sample is shown and the seed is not fetched

### Requirement: Load the build plan stays human
"Load the build plan" SHALL be a button in the empty state and in the header's menu; with items present it SHALL ask the person to confirm ("Replace <n> items with the build plan? No undo") before replacing them with the seed; it SHALL not be a tool and SHALL be listed as withheld (`tracker.load_seed`).

#### Scenario: Replace with confirmation
- **GIVEN** the sample is loaded
- **WHEN** the person presses "Load the build plan" and confirms
- **THEN** the queue shows the seeded items and the revision increased
